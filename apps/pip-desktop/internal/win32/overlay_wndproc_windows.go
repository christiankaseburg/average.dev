//go:build windows

package win32

import (
	"math"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/pip"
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
	case wmHotKey:
		m.handleHotKey(wParam)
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
		if m.registeredHK {
			_, _, _ = procUnregisterHotKey.Call(hwnd, hotkeyID)
			m.registeredHK = false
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
		return HTTransparent
	}
	rect, ok := getWindowRect(hwnd)
	if !ok {
		return HTCaption
	}
	x := int32(int16(lParam & 0xFFFF))
	y := int32(int16((lParam >> 16) & 0xFFFF))
	border := m.scaledBorderPx(hwnd)
	return HitTestBorder(x, y, rect, border)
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

func lParamToRectPtr(lParam uintptr) *Rect {
	ptr := *(*unsafe.Pointer)(unsafe.Pointer(&lParam))
	return (*Rect)(ptr)
}

func (m *OverlayManager) handleSizing(card *overlayCard, edge, lParam uintptr) uintptr {
	m.draggingCardHwnd = card.hwnd
	m.syncCardBorderColorOnThread(card)
	if !m.settings.LockAspectRatio || card.sourceAspect <= 0 || lParam == 0 {
		return 0
	}
	rectPtr := lParamToRectPtr(lParam)
	*rectPtr = ApplyAspectRatioSizing(*rectPtr, edge, card.sourceAspect, minResizeWidth)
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
		target, didClamp := ClampToPaddedWorkArea(curRect, workArea, margin)
		snapped, corner, didSnap := ComputeCornerSnap(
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

func (m *OverlayManager) handleHotKey(id uintptr) {
	if id != hotkeyID {
		return
	}
	m.mu.RLock()
	listener := m.hotkeyListener
	m.mu.RUnlock()
	if listener != nil {
		go listener()
	}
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
