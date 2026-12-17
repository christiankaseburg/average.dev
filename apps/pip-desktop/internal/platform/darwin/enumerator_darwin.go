//go:build darwin

package darwin

/*
#include <stdlib.h>
#include "darwin_cgo.h"
*/
import "C"
import (
	"cmp"
	"fmt"
	"os"
	"slices"
	"strings"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"average.dev/apps/pip-desktop/internal/pip"
)

// WindowEnumerator discovers selectable top-level macOS windows via CoreGraphics and AppKit.
type WindowEnumerator struct {
	selfPID uint32
}

// NewWindowEnumerator constructs a macOS WindowEnumerator bound to the current process PID.
func NewWindowEnumerator() *WindowEnumerator {
	return &WindowEnumerator{
		selfPID: uint32(os.Getpid()),
	}
}

// ListWindows enumerates visible user application windows sorted alphabetically by title.
func (e *WindowEnumerator) ListWindows() ([]pip.WindowInfo, error) {
	var rawPtr *C.PeekBoxDarwinWindowInfo
	var count C.int
	rc := C.peekbox_darwin_list_windows(C.uint32_t(e.selfPID), &rawPtr, &count)
	if rc != 0 {
		return nil, fmt.Errorf("CoreGraphics window enumeration failed")
	}
	if rawPtr == nil || count <= 0 {
		return []pip.WindowInfo{}, nil
	}
	defer C.peekbox_darwin_free_windows(rawPtr, count)

	rawSlice := unsafe.Slice(rawPtr, int(count))
	results := make([]pip.WindowInfo, 0, len(rawSlice))
	for _, item := range rawSlice {
		title := C.GoString(item.title)
		w := int(item.width)
		h := int(item.height)
		if !overlay.ShouldIncludeWindow(overlay.WindowFilterInput{
			IsVisible: true,
			Title:     title,
			PID:       uint32(item.pid),
			SelfPID:   e.selfPID,
			Width:     w,
			Height:    h,
		}) {
			continue
		}

		procName := C.GoString(item.processName)
		if procName == "" {
			procName = "Application"
		}
		results = append(results, pip.WindowInfo{
			WindowID:       uint64(item.windowId),
			Title:          title,
			ProcessName:    procName,
			ExecutablePath: C.GoString(item.executablePath),
			IconDataURL:    C.GoString(item.iconBase64),
			Width:          w,
			Height:         h,
			IsMinimized:    !bool(item.isOnScreen),
		})
	}

	slices.SortFunc(results, func(a, b pip.WindowInfo) int {
		if titleCmp := cmp.Compare(strings.ToLower(a.Title), strings.ToLower(b.Title)); titleCmp != 0 {
			return titleCmp
		}
		return cmp.Compare(a.WindowID, b.WindowID)
	})
	return results, nil
}
