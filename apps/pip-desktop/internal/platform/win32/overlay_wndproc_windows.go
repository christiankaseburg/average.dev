//go:build windows

package win32

import (
	"math"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	htTransparent uintptr = ^uintptr(0)
	htCaption     uintptr = 2
	htLeft        uintptr = 10
	htRight       uintptr = 11
	htTop         uintptr = 12
	htTopLeft     uintptr = 13
	htTopRight    uintptr = 14
	htBottom      uintptr = 15
	htBottomLeft  uintptr = 16
	htBottomRight uintptr = 17

	wmszLeft        uintptr = 1
	wmszRight       uintptr = 2
	wmszTop         uintptr = 3
	wmszTopLeft     uintptr = 4
	wmszTopRight    uintptr = 5
	wmszBottom      uintptr = 6
	wmszBottomLeft  uintptr = 7
	wmszBottomRight uintptr = 8
)

func (m *OverlayManager) wndProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	if hwnd == m.hostHwnd.Load() {
		return m.hostWndProc(hwnd, msg, wParam, lParam)
	}
	card := m.cards[hwnd]
	if card == nil {
		ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
		return ret
	}
	return m.cardWndProc(card, msg, wParam, lParam)
}

func (m *OverlayManager) hostWndProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmAppDispatch:
		m.drainDispatchQueue()
		return 0
	case wmTimer:
		if wParam == healthTimerID {
			m.handleHealthCheck()
		}
		return 0
	case wmDestroy:
		if m.healthTimerActive {
			_, _, _ = procKillTimer.Call(hwnd, healthTimerID)
			m.healthTimerActive = false
		}
		if m.guideHwnd != 0 {
			_, _, _ = procDestroyWindow.Call(m.guideHwnd)
			m.guideHwnd = 0
		}
		m.detachAllOnThread()
		_, _, _ = procPostQuitMessage.Call(0)
		return 0
	default:
		ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
		return ret
	}
}

func (m *OverlayManager) cardWndProc(card *overlayCard, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmNCHitTest:
		return m.handleNCHitTest(card.hwnd, lParam)
	case wmSizing:
		return m.handleSizing(card, wParam, lParam)
	case wmMoving:
		m.handleMoving(card)
		ret, _, _ := procDefWindowProcW.Call(card.hwnd, uintptr(msg), wParam, lParam)
		m.emitLiveGeometryThrottled()
		return ret
	case wmSize:
		m.updateThumbnailOnThread(card)
		if m.draggingCardHwnd == card.hwnd {
			m.emitLiveGeometryThrottled()
		}
		return 0
	case wmExitSizeMove:
		m.handleExitSizeMove(card)
		return 0
	case wmDpiChanged:
		m.handleDpiChanged(card, lParam)
		return 0
	case wmDestroy:
		// Individual card destruction must never terminate the shared host message loop.
		m.unregisterThumbnailOnThread(card)
		return 0
	default:
		ret, _, _ := procDefWindowProcW.Call(card.hwnd, uintptr(msg), wParam, lParam)
		return ret
	}
}

func (m *OverlayManager) handleNCHitTest(hwnd uintptr, lParam uintptr) uintptr {
	if m.settings.ClickThrough {
		return htTransparent
	}
	rect, ok := getWindowRect(hwnd)
	if !ok {
		return htCaption
	}
	x := int32(int16(lParam & 0xFFFF))
	y := int32(int16((lParam >> 16) & 0xFFFF))
	border := m.scaledBorderPx(hwnd)
	return hitRegionToWin32(overlay.HitTestBorder(x, y, rect, border))
}

func hitRegionToWin32(region overlay.HitRegion) uintptr {
	switch region {
	case overlay.HitTransparent:
		return htTransparent
	case overlay.HitLeft:
		return htLeft
	case overlay.HitRight:
		return htRight
	case overlay.HitTop:
		return htTop
	case overlay.HitTopLeft:
		return htTopLeft
	case overlay.HitTopRight:
		return htTopRight
	case overlay.HitBottom:
		return htBottom
	case overlay.HitBottomLeft:
		return htBottomLeft
	case overlay.HitBottomRight:
		return htBottomRight
	default:
		return htCaption
	}
}

func win32EdgeToOverlay(edge uintptr) overlay.ResizeEdge {
	switch edge {
	case wmszLeft:
		return overlay.EdgeLeft
	case wmszRight:
		return overlay.EdgeRight
	case wmszTop:
		return overlay.EdgeTop
	case wmszTopLeft:
		return overlay.EdgeTopLeft
	case wmszTopRight:
		return overlay.EdgeTopRight
	case wmszBottom:
		return overlay.EdgeBottom
	case wmszBottomLeft:
		return overlay.EdgeBottomLeft
	default:
		return overlay.EdgeBottomRight
	}
}

func (m *OverlayManager) scaledBorderPx(hwnd uintptr) int32 {
	if procGetDpiForWindow.Find() != nil {
		return baseBorderHitPx
	}
	dpi, _, _ := procGetDpiForWindow.Call(hwnd)
	if dpi == 0 {
		return baseBorderHitPx
	}
	return int32(math.Round(float64(baseBorderHitPx) * float64(dpi) / 96.0))
}

func lParamToRectPtr(lParam uintptr) *overlay.Rect {
	ptr := *(*unsafe.Pointer)(unsafe.Pointer(&lParam))
	return (*overlay.Rect)(ptr)
}

func (m *OverlayManager) handleSizing(card *overlayCard, edge, lParam uintptr) uintptr {
	m.draggingCardHwnd = card.hwnd
	m.syncCardBorderColorOnThread(card)
	if !m.settings.LockAspectRatio || card.sourceAspect <= 0 || lParam == 0 {
		return 0
	}
	rectPtr := lParamToRectPtr(lParam)
	*rectPtr = overlay.ApplyAspectRatioSizing(*rectPtr, win32EdgeToOverlay(edge), card.sourceAspect, minResizeWidth)
	return 1
}

func (m *OverlayManager) handleMoving(card *overlayCard) {
	m.draggingCardHwnd = card.hwnd
	m.syncCardBorderColorOnThread(card)
	if !m.settings.SnapEnabled {
		return
	}
	m.setDragGuideActiveOnThread(true)
}

func (m *OverlayManager) handleExitSizeMove(card *overlayCard) {
	m.draggingCardHwnd = 0
	m.setDragGuideActiveOnThread(false)
	curRect, ok := getWindowRect(card.hwnd)
	if !ok {
		m.syncAllCardBorderColorsOnThread()
		return
	}
	m.focusedPinID = card.id
	card.activeCorner = pip.CornerNone
	if m.settings.SnapEnabled {
		workArea, _ := getMonitorWorkArea(card.hwnd)
		margin := int32(m.settings.SnapMarginPx)
		target, didClamp := overlay.ClampToPaddedWorkArea(curRect, workArea, margin)
		snapped, corner, didSnap := overlay.ComputeCornerSnap(
			target,
			workArea,
			int32(m.settings.SnapThresholdPx),
			margin,
		)
		if didSnap {
			card.activeCorner = corner
			target = snapped
		}
		if didSnap || didClamp {
			_, _, _ = procSetWindowPos.Call(
				card.hwnd, hwndTopmost,
				uintptr(target.Left), uintptr(target.Top), uintptr(target.Width()), uintptr(target.Height()),
				swpNoSize|swpNoActivate,
			)
		}
	}
	m.syncAllCardBorderColorsOnThread()
	m.emitStateChange()
}

func (m *OverlayManager) handleDpiChanged(card *overlayCard, lParam uintptr) {
	if lParam == 0 {
		return
	}
	suggested := lParamToRectPtr(lParam)
	_, _, _ = procSetWindowPos.Call(
		card.hwnd, hwndTopmost,
		uintptr(suggested.Left), uintptr(suggested.Top), uintptr(suggested.Width()), uintptr(suggested.Height()),
		swpNoZOrder|swpNoActivate,
	)
	m.updateThumbnailOnThread(card)
	m.emitStateChange()
}

func (m *OverlayManager) handleHealthCheck() {
	if len(m.cardOrder) == 0 {
		return
	}

	dirty := false
	ids := append([]string(nil), m.cardOrder...)
	for _, pinID := range ids {
		card := m.byID[pinID]
		if card == nil {
			continue
		}
		if !isValidWindow(card.targetHWND) {
			m.deletePinOnThread(card.id)
			dirty = true
			continue
		}
		if card.hThumb != 0 && m.settings.LockAspectRatio {
			m.syncCardAspectOnThread(card)
		}
	}
	if dirty {
		m.emitStateChange()
	}
}

func (m *OverlayManager) syncCardAspectOnThread(card *overlayCard) {
	nextAspect := m.querySourceAspect(card)
	if nextAspect <= 0 || card.sourceAspect <= 0 || math.Abs(nextAspect-card.sourceAspect) <= 0.02 {
		return
	}

	card.sourceAspect = nextAspect
	curRect, ok := getWindowRect(card.hwnd)
	if !ok {
		return
	}
	newHeight := int32(math.Round(float64(curRect.Width()) / nextAspect))
	if newHeight < 90 {
		newHeight = 90
	}
	_, _, _ = procSetWindowPos.Call(
		card.hwnd, hwndTopmost,
		uintptr(curRect.Left), uintptr(curRect.Top), uintptr(curRect.Width()), uintptr(newHeight),
		swpNoMove|swpNoActivate,
	)
	m.updateThumbnailOnThread(card)
}
