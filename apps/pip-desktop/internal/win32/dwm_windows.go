//go:build windows

package win32

import (
	"encoding/binary"
	"sync"
	"syscall"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/pip"
	"golang.org/x/sys/windows"
)

var (
	modUser32   = windows.NewLazySystemDLL("user32.dll")
	modDwmapi   = windows.NewLazySystemDLL("dwmapi.dll")
	modGdi32    = windows.NewLazySystemDLL("gdi32.dll")
	modKernel32 = windows.NewLazySystemDLL("kernel32.dll")
	modShell32  = windows.NewLazySystemDLL("shell32.dll")

	// user32.dll
	procRegisterClassExW           = modUser32.NewProc("RegisterClassExW")
	procCreateWindowExW            = modUser32.NewProc("CreateWindowExW")
	procDestroyWindow              = modUser32.NewProc("DestroyWindow")
	procDefWindowProcW             = modUser32.NewProc("DefWindowProcW")
	procGetMessageW                = modUser32.NewProc("GetMessageW")
	procTranslateMessage           = modUser32.NewProc("TranslateMessage")
	procDispatchMessageW           = modUser32.NewProc("DispatchMessageW")
	procPostMessageW               = modUser32.NewProc("PostMessageW")
	procPostQuitMessage            = modUser32.NewProc("PostQuitMessage")
	procShowWindow                 = modUser32.NewProc("ShowWindow")
	procSetWindowPos               = modUser32.NewProc("SetWindowPos")
	procGetWindowRect              = modUser32.NewProc("GetWindowRect")
	procGetClientRect              = modUser32.NewProc("GetClientRect")
	procSetLayeredWindowAttributes = modUser32.NewProc("SetLayeredWindowAttributes")
	procUpdateLayeredWindow        = modUser32.NewProc("UpdateLayeredWindow")
	procGetWindowLongPtrW          = modUser32.NewProc("GetWindowLongPtrW")
	procSetWindowLongPtrW          = modUser32.NewProc("SetWindowLongPtrW")
	procGetClassLongPtrW           = modUser32.NewProc("GetClassLongPtrW")
	procMonitorFromWindow          = modUser32.NewProc("MonitorFromWindow")
	procMonitorFromRect            = modUser32.NewProc("MonitorFromRect")
	procEnumDisplayMonitors        = modUser32.NewProc("EnumDisplayMonitors")
	procGetMonitorInfoW            = modUser32.NewProc("GetMonitorInfoW")
	procRegisterHotKey             = modUser32.NewProc("RegisterHotKey")
	procUnregisterHotKey           = modUser32.NewProc("UnregisterHotKey")
	procSetTimer                   = modUser32.NewProc("SetTimer")
	procKillTimer                  = modUser32.NewProc("KillTimer")
	procIsWindow                   = modUser32.NewProc("IsWindow")
	procIsWindowVisible            = modUser32.NewProc("IsWindowVisible")
	procIsIconic                   = modUser32.NewProc("IsIconic")
	procEnumWindows                = modUser32.NewProc("EnumWindows")
	procGetWindowTextLengthW       = modUser32.NewProc("GetWindowTextLengthW")
	procGetWindowTextW             = modUser32.NewProc("GetWindowTextW")
	procGetWindowThreadProcessId   = modUser32.NewProc("GetWindowThreadProcessId")
	procSendMessageTimeoutW        = modUser32.NewProc("SendMessageTimeoutW")
	procLoadCursorW                = modUser32.NewProc("LoadCursorW")
	procGetIconInfo                = modUser32.NewProc("GetIconInfo")
	procDestroyIcon                = modUser32.NewProc("DestroyIcon")
	procGetDC                      = modUser32.NewProc("GetDC")
	procReleaseDC                  = modUser32.NewProc("ReleaseDC")
	procSetProcessDpiAwarenessCtx  = modUser32.NewProc("SetProcessDpiAwarenessContext")
	procGetDpiForWindow            = modUser32.NewProc("GetDpiForWindow")
	procPrintWindow                = modUser32.NewProc("PrintWindow")

	// dwmapi.dll
	procDwmRegisterThumbnail         = modDwmapi.NewProc("DwmRegisterThumbnail")
	procDwmUnregisterThumbnail       = modDwmapi.NewProc("DwmUnregisterThumbnail")
	procDwmUpdateThumbnailProperties = modDwmapi.NewProc("DwmUpdateThumbnailProperties")
	procDwmQueryThumbnailSourceSize  = modDwmapi.NewProc("DwmQueryThumbnailSourceSize")
	procDwmGetWindowAttribute        = modDwmapi.NewProc("DwmGetWindowAttribute")
	procDwmSetWindowAttribute        = modDwmapi.NewProc("DwmSetWindowAttribute")

	// gdi32.dll
	procCreateSolidBrush       = modGdi32.NewProc("CreateSolidBrush")
	procDeleteObject           = modGdi32.NewProc("DeleteObject")
	procGetObjectW             = modGdi32.NewProc("GetObjectW")
	procGetDIBits              = modGdi32.NewProc("GetDIBits")
	procCreateCompatibleDC     = modGdi32.NewProc("CreateCompatibleDC")
	procDeleteDC               = modGdi32.NewProc("DeleteDC")
	procCreateCompatibleBitmap = modGdi32.NewProc("CreateCompatibleBitmap")
	procCreateDIBSection       = modGdi32.NewProc("CreateDIBSection")
	procSelectObject           = modGdi32.NewProc("SelectObject")

	// kernel32.dll
	procGetModuleHandleW = modKernel32.NewProc("GetModuleHandleW")

	// shell32.dll
	procSHGetFileInfoW = modShell32.NewProc("SHGetFileInfoW")
)

const (
	dwmTnpRectDestination      uint32 = 0x00000001
	dwmTnpRectSource           uint32 = 0x00000002
	dwmTnpOpacity              uint32 = 0x00000004
	dwmTnpVisible              uint32 = 0x00000008
	dwmTnpSourceClientAreaOnly uint32 = 0x00000010

	dwmwaWindowCornerPreference uint32 = 33
	dwmwaBorderColor            uint32 = 34
	dwmwcpRound                 uint32 = 2
	dwmwaColorNone              uint32 = 0xFFFFFFFE
	dwmwaColorUnlockedBorder    uint32 = 0x00F8BD38 // BGR for #38bdf8
	dwmwaColorHighlightedBorder uint32 = 0x004444EF // BGR for #ef4444
	monitorInfoPrimary          uint32 = 0x00000001

	dibRGBColors     uint32  = 0
	biRGB            uint32  = 0
	swHide           uintptr = 0
	swShowNoActivate uintptr = 4
)

type dwmThumbnailProps struct {
	dwFlags               uint32
	rcDestination         Rect
	rcSource              Rect
	opacity               uint8
	fVisible              bool
	fSourceClientAreaOnly bool
}

// packDWMThumbnailProperties serializes DWM_THUMBNAIL_PROPERTIES using 1-byte packing (pshpack1.h).
func packDWMThumbnailProperties(props dwmThumbnailProps) [45]byte {
	var buf [45]byte
	binary.LittleEndian.PutUint32(buf[0:4], props.dwFlags)
	putRect(buf[4:20], props.rcDestination)
	putRect(buf[20:36], props.rcSource)
	buf[36] = props.opacity
	if props.fVisible {
		binary.LittleEndian.PutUint32(buf[37:41], 1)
	}
	if props.fSourceClientAreaOnly {
		binary.LittleEndian.PutUint32(buf[41:45], 1)
	}
	return buf
}

func putRect(dst []byte, r Rect) {
	binary.LittleEndian.PutUint32(dst[0:4], uint32(r.Left))
	binary.LittleEndian.PutUint32(dst[4:8], uint32(r.Top))
	binary.LittleEndian.PutUint32(dst[8:12], uint32(r.Right))
	binary.LittleEndian.PutUint32(dst[12:16], uint32(r.Bottom))
}

type winSize struct {
	Cx int32
	Cy int32
}

type winPoint struct {
	X int32
	Y int32
}

type blendFunction struct {
	BlendOp             byte
	BlendFlags          byte
	SourceConstantAlpha byte
	AlphaFormat         byte
}

type monitorInfoExW struct {
	cbSize    uint32
	rcMonitor Rect
	rcWork    Rect
	dwFlags   uint32
	szDevice  [32]uint16
}

type wndClassExW struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type createStructW struct {
	lpCreateParams uintptr
}

type winMsg struct {
	hwnd    uintptr
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	pt      struct{ x, y int32 }
}

type bitmapInfoHeader struct {
	biSize          uint32
	biWidth         int32
	biHeight        int32
	biPlanes        uint16
	biBitCount      uint16
	biCompression   uint32
	biSizeImage     uint32
	biXPelsPerMeter int32
	biYPelsPerMeter int32
	biClrUsed       uint32
	biClrImportant  uint32
}

// SetProcessDPIAwareV2 configures Per-Monitor V2 DPI scaling for crisp multi-DPI overlays.
func SetProcessDPIAwareV2() {
	// DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 = (DPI_AWARENESS_CONTEXT)-4
	if procSetProcessDpiAwarenessCtx.Find() == nil {
		_, _, _ = procSetProcessDpiAwarenessCtx.Call(^uintptr(3))
	}
}

func getWindowLongPtr(hwnd uintptr, index int32) uintptr {
	r, _, _ := procGetWindowLongPtrW.Call(hwnd, uintptr(index))
	return r
}

func setWindowLongPtr(hwnd uintptr, index int32, val uintptr) {
	_, _, _ = procSetWindowLongPtrW.Call(hwnd, uintptr(index), val)
}

func getClassLongPtr(hwnd uintptr, index int32) uintptr {
	r, _, _ := procGetClassLongPtrW.Call(hwnd, uintptr(index))
	return r
}

func getWindowRect(hwnd uintptr) (Rect, bool) {
	var r Rect
	ret, _, _ := procGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
	return r, ret != 0
}

func getClientRect(hwnd uintptr) (Rect, bool) {
	var r Rect
	ret, _, _ := procGetClientRect.Call(hwnd, uintptr(unsafe.Pointer(&r)))
	return r, ret != 0
}

func getMonitorWorkArea(hwnd uintptr) (Rect, string) {
	const monitorDefaultToNearest = 2
	hMon, _, _ := procMonitorFromWindow.Call(hwnd, monitorDefaultToNearest)
	return monitorWorkAreaFromHandle(hMon)
}

func getMonitorWorkAreaForRect(r Rect) (Rect, string) {
	const monitorDefaultToNearest = 2
	hMon, _, _ := procMonitorFromRect.Call(uintptr(unsafe.Pointer(&r)), monitorDefaultToNearest)
	return monitorWorkAreaFromHandle(hMon)
}

func monitorWorkAreaFromHandle(hMon uintptr) (Rect, string) {
	if hMon == 0 {
		return Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}, ""
	}
	var mi monitorInfoExW
	mi.cbSize = uint32(unsafe.Sizeof(mi))
	ret, _, _ := procGetMonitorInfoW.Call(hMon, uintptr(unsafe.Pointer(&mi)))
	if ret == 0 {
		return Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}, ""
	}
	return mi.rcWork, syscall.UTF16ToString(mi.szDevice[:])
}

var (
	enumMonitorsMu       sync.Mutex
	enumMonitorsResults  []pip.MonitorInfo
	enumMonitorsCallback = syscall.NewCallback(enumMonitorsProc)
)

func enumMonitorsProc(hMon uintptr, _ uintptr, _ uintptr, _ uintptr) uintptr {
	var mi monitorInfoExW
	mi.cbSize = uint32(unsafe.Sizeof(mi))
	ret, _, _ := procGetMonitorInfoW.Call(hMon, uintptr(unsafe.Pointer(&mi)))
	if ret != 0 {
		enumMonitorsResults = append(enumMonitorsResults, pip.MonitorInfo{
			DeviceName: syscall.UTF16ToString(mi.szDevice[:]),
			Bounds:     mi.rcMonitor.ToOverlayRect(),
			WorkArea:   mi.rcWork.ToOverlayRect(),
			IsPrimary:  (mi.dwFlags & monitorInfoPrimary) != 0,
		})
	}
	return 1
}

func enumMonitors() ([]pip.MonitorInfo, error) {
	enumMonitorsMu.Lock()
	defer enumMonitorsMu.Unlock()

	enumMonitorsResults = nil
	ret, _, callErr := procEnumDisplayMonitors.Call(0, 0, enumMonitorsCallback, 0)
	if ret == 0 && len(enumMonitorsResults) == 0 {
		return nil, callErr
	}
	out := make([]pip.MonitorInfo, len(enumMonitorsResults))
	copy(out, enumMonitorsResults)
	enumMonitorsResults = nil
	return out, nil
}

func isWindowVisible(hwnd uintptr) bool {
	r, _, _ := procIsWindowVisible.Call(hwnd)
	return r != 0
}

func isIconic(hwnd uintptr) bool {
	r, _, _ := procIsIconic.Call(hwnd)
	return r != 0
}

func isValidWindow(hwnd uintptr) bool {
	r, _, _ := procIsWindow.Call(hwnd)
	return r != 0
}
