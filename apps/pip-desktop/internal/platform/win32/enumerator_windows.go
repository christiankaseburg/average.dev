//go:build windows

package win32

import (
	"cmp"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"average.dev/apps/pip-desktop/internal/pip"
	"golang.org/x/sys/windows"
)

const (
	wsExToolWindow   uintptr = 0x00000080
	wsExAppWindow    uintptr = 0x00040000
	gwlExStyle       int32   = -20
	dwmwaCloaked     uint32  = 14
	processQueryInfo uint32  = 0x1000
)

type enumSession struct {
	enumerator *DesktopEnumerator
	collected  []pip.WindowInfo
}

var (
	enumMu            sync.Mutex
	activeEnumSession *enumSession
	enumWindowsCallback = syscall.NewCallback(enumWindowsTrampoline)
)

func enumWindowsTrampoline(hwnd uintptr, _ uintptr) uintptr {
	session := activeEnumSession
	if session == nil {
		return 0
	}
	if info, ok := session.enumerator.inspectWindow(hwnd); ok {
		session.collected = append(session.collected, info)
	}
	return 1
}

// DesktopEnumerator discovers visible top-level windows using Win32 and DWM APIs.
type DesktopEnumerator struct {
	selfPID uint32
}

// NewDesktopEnumerator constructs a DesktopEnumerator bound to the current process PID.
func NewDesktopEnumerator() *DesktopEnumerator {
	return &DesktopEnumerator{
		selfPID: uint32(os.Getpid()),
	}
}

// ListWindows enumerates user-visible top-level windows sorted alphabetically by title.
func (e *DesktopEnumerator) ListWindows() ([]pip.WindowInfo, error) {
	enumMu.Lock()
	session := &enumSession{enumerator: e}
	activeEnumSession = session
	ret, _, callErr := procEnumWindows.Call(enumWindowsCallback, 0)
	activeEnumSession = nil
	enumMu.Unlock()

	if ret == 0 {
		return nil, callErr
	}

	slices.SortFunc(session.collected, func(a, b pip.WindowInfo) int {
		if titleCmp := cmp.Compare(strings.ToLower(a.Title), strings.ToLower(b.Title)); titleCmp != 0 {
			return titleCmp
		}
		return cmp.Compare(a.WindowID, b.WindowID)
	})
	return session.collected, nil
}

func (e *DesktopEnumerator) inspectWindow(hwnd uintptr) (pip.WindowInfo, bool) {
	visible := isWindowVisible(hwnd)
	if !visible {
		return pip.WindowInfo{}, false
	}

	title := getWindowTitle(hwnd)
	if title == "" {
		return pip.WindowInfo{}, false
	}

	var cloaked uint32
	_, _, _ = procDwmGetWindowAttribute.Call(
		hwnd,
		uintptr(dwmwaCloaked),
		uintptr(unsafe.Pointer(&cloaked)),
		unsafe.Sizeof(cloaked),
	)

	exStyle := getWindowLongPtr(hwnd, gwlExStyle)
	var pid uint32
	_, _, _ = procGetWindowThreadProcessId.Call(hwnd, uintptr(unsafe.Pointer(&pid)))

	rect, rectOK := getWindowRect(hwnd)
	if !rectOK {
		return pip.WindowInfo{}, false
	}

	filterInput := overlay.WindowFilterInput{
		IsVisible:    visible,
		Title:        title,
		IsHidden:     cloaked != 0,
		IsToolWindow: (exStyle & wsExToolWindow) != 0,
		IsAppWindow:  (exStyle & wsExAppWindow) != 0,
		PID:          pid,
		SelfPID:      e.selfPID,
		Width:        int(rect.Width()),
		Height:       int(rect.Height()),
	}
	if !overlay.ShouldIncludeWindow(filterInput) {
		return pip.WindowInfo{}, false
	}

	exePath := queryProcessPath(pid)
	procName := filepath.Base(exePath)
	if procName == "." || procName == "" {
		procName = "Application"
	}

	return pip.WindowInfo{
		WindowID:       uint64(hwnd),
		Title:          title,
		ProcessName:    procName,
		ExecutablePath: exePath,
		IconDataURL:    extractWindowIconDataURL(hwnd, exePath),
		Width:          int(rect.Width()),
		Height:         int(rect.Height()),
		IsMinimized:    isIconic(hwnd),
	}, true
}

func getWindowTitle(hwnd uintptr) string {
	length, _, _ := procGetWindowTextLengthW.Call(hwnd)
	if length == 0 {
		return ""
	}
	buf := make([]uint16, length+1)
	copied, _, _ := procGetWindowTextW.Call(hwnd, uintptr(unsafe.Pointer(&buf[0])), length+1)
	if copied == 0 {
		return ""
	}
	return windows.UTF16ToString(buf[:copied])
}

func queryProcessPath(pid uint32) string {
	if pid == 0 {
		return ""
	}
	handle, err := windows.OpenProcess(processQueryInfo, false, pid)
	if err != nil {
		return ""
	}
	defer func() {
		_ = windows.CloseHandle(handle)
	}()

	buf := make([]uint16, 1024)
	size := uint32(len(buf))
	err = windows.QueryFullProcessImageName(handle, 0, &buf[0], &size)
	if err != nil || size == 0 {
		return ""
	}
	return windows.UTF16ToString(buf[:size])
}
