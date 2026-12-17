//go:build windows

package win32

import (
	"fmt"
	"sync"
	"syscall"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"golang.org/x/sys/windows"
)

const (
	guideClassName = "PeekBoxPaddingGuideWindow"
	ulwAlpha       = 0x00000002
	acSrcOver      = 0x00
	acSrcAlpha     = 0x01
)

var (
	guideClassOnce sync.Once
	guideClassErr  error
	guideClassPtr  *uint16
	guideHInstance uintptr
	guideWndProc   = syscall.NewCallback(guideWndProcTrampoline)
)

func guideWndProcTrampoline(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
	return ret
}

func ensureGuideWindowClass() error {
	guideClassOnce.Do(func() {
		hInst, _, _ := procGetModuleHandleW.Call(0)
		classPtr, err := windows.UTF16PtrFromString(guideClassName)
		if err != nil {
			guideClassErr = err
			return
		}

		wc := wndClassExW{
			cbSize:        uint32(unsafe.Sizeof(wndClassExW{})),
			lpfnWndProc:   guideWndProc,
			hInstance:     hInst,
			lpszClassName: classPtr,
		}

		atom, _, regErr := procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
		if atom == 0 {
			guideClassErr = fmt.Errorf("RegisterClassExW guide failed: %w", regErr)
			return
		}

		guideHInstance = hInst
		guideClassPtr = classPtr
	})
	return guideClassErr
}

func (m *OverlayManager) createGuideWindow() error {
	if err := ensureGuideWindowClass(); err != nil {
		return err
	}

	exStyle := wsExTopmost | wsExLayered | wsExTransparent | wsExToolWindow | wsExNoActivate
	titlePtr, _ := windows.UTF16PtrFromString("PeekBox Padding Guide")
	hwnd, _, createErr := procCreateWindowExW.Call(
		exStyle,
		uintptr(unsafe.Pointer(guideClassPtr)),
		uintptr(unsafe.Pointer(titlePtr)),
		wsPopup,
		0, 0, 1, 1,
		0, 0, guideHInstance, 0,
	)
	if hwnd == 0 {
		return fmt.Errorf("CreateWindowExW guide failed: %w", createErr)
	}

	m.guideHwnd = hwnd
	return nil
}

func (m *OverlayManager) setPaddingGuideVisibleOnThread(visible bool) {
	m.uiGuideVisible = visible
	m.syncPaddingGuideOnThread()
}

func (m *OverlayManager) setDragGuideActiveOnThread(active bool) {
	m.dragGuideActive = active
	m.syncPaddingGuideOnThread()
}

func (m *OverlayManager) syncPaddingGuideOnThread() {
	if m.guideHwnd == 0 {
		return
	}
	if !m.uiGuideVisible && !m.dragGuideActive {
		if m.guideShown {
			_, _, _ = procShowWindow.Call(m.guideHwnd, swHide)
			m.guideShown = false
		}
		return
	}
	m.updatePaddingGuideOnThread()
}

func (m *OverlayManager) guideAnchorCard() *overlayCard {
	if m.draggingCardHwnd != 0 {
		if card := m.cards[m.draggingCardHwnd]; card != nil {
			return card
		}
	}
	if m.focusedPinID != "" {
		if card := m.byID[m.focusedPinID]; card != nil {
			return card
		}
	}
	if len(m.cardOrder) > 0 {
		return m.byID[m.cardOrder[0]]
	}
	return nil
}

func (m *OverlayManager) guideAnchorHwnd() uintptr {
	if card := m.guideAnchorCard(); card != nil && card.hwnd != 0 {
		return card.hwnd
	}
	return m.hostHwnd.Load()
}

func (m *OverlayManager) updatePaddingGuideOnThread() {
	if m.guideHwnd == 0 {
		return
	}

	workArea, _ := getMonitorWorkArea(m.guideAnchorHwnd())
	margin := int32(m.settings.SnapMarginPx)
	w := workArea.Width()
	h := workArea.Height()
	if w < 2 || h < 2 {
		_, _, _ = procShowWindow.Call(m.guideHwnd, swHide)
		m.guideShown = false
		return
	}

	if m.guideShown && workArea == m.lastGuideWorkArea && margin == m.lastGuideMargin {
		return
	}

	if !m.paintLayeredGuide(workArea, w, h, margin) {
		return
	}
	m.lastGuideWorkArea = workArea
	m.lastGuideMargin = margin

	insertAfter := hwndTopmost
	if card := m.guideAnchorCard(); card != nil && card.cardVisible && card.hwnd != 0 {
		insertAfter = card.hwnd
	}
	_, _, _ = procSetWindowPos.Call(
		m.guideHwnd, insertAfter,
		uintptr(workArea.Left), uintptr(workArea.Top), uintptr(w), uintptr(h),
		swpNoActivate|swpShowWindow,
	)
	m.guideShown = true
}

func (m *OverlayManager) paintLayeredGuide(workArea overlay.Rect, w, h, margin int32) bool {
	screenDC, _, _ := procGetDC.Call(0)
	if screenDC == 0 {
		return false
	}
	defer func() {
		_, _, _ = procReleaseDC.Call(0, screenDC)
	}()

	memDC, _, _ := procCreateCompatibleDC.Call(screenDC)
	if memDC == 0 {
		return false
	}
	defer func() {
		_, _, _ = procDeleteDC.Call(memDC)
	}()

	bmi := bitmapInfoHeader{
		biSize:        uint32(unsafe.Sizeof(bitmapInfoHeader{})),
		biWidth:       w,
		biHeight:      -h, // top-down DIB
		biPlanes:      1,
		biBitCount:    32,
		biCompression: biRGB,
	}

	var bitsPtr unsafe.Pointer
	dib, _, _ := procCreateDIBSection.Call(
		screenDC,
		uintptr(unsafe.Pointer(&bmi)),
		uintptr(dibRGBColors),
		uintptr(unsafe.Pointer(&bitsPtr)),
		0, 0,
	)
	if dib == 0 || bitsPtr == nil {
		return false
	}
	defer func() {
		_, _, _ = procDeleteObject.Call(dib)
	}()

	pixels := unsafe.Slice((*byte)(bitsPtr), int(w)*int(h)*4)
	overlay.RenderPaddingGuidePixels(pixels, int(w), int(h), int(margin), overlay.PixelOrderBGRA)

	oldBmp, _, _ := procSelectObject.Call(memDC, dib)
	defer func() {
		if oldBmp != 0 {
			_, _, _ = procSelectObject.Call(memDC, oldBmp)
		}
	}()

	ptDst := winPoint{X: workArea.Left, Y: workArea.Top}
	size := winSize{Cx: w, Cy: h}
	ptSrc := winPoint{X: 0, Y: 0}
	blend := blendFunction{
		BlendOp:             acSrcOver,
		BlendFlags:          0,
		SourceConstantAlpha: 255,
		AlphaFormat:         acSrcAlpha,
	}

	ret, _, _ := procUpdateLayeredWindow.Call(
		m.guideHwnd,
		screenDC,
		uintptr(unsafe.Pointer(&ptDst)),
		uintptr(unsafe.Pointer(&size)),
		memDC,
		uintptr(unsafe.Pointer(&ptSrc)),
		0,
		uintptr(unsafe.Pointer(&blend)),
		ulwAlpha,
	)
	return ret != 0
}
