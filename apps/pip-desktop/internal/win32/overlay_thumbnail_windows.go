//go:build windows

package win32

import (
	"fmt"
	"math"
	"time"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/pip"
	"golang.org/x/sys/windows"
)

func (m *OverlayManager) createCardWindow() (uintptr, error) {
	if err := ensureOverlayWindowClass(); err != nil {
		return 0, err
	}

	exStyle := wsExTopmost | wsExLayered | wsExToolWindow | wsExNoActivate
	titlePtr, _ := windows.UTF16PtrFromString("PeekBox Overlay")
	hwnd, _, createErr := procCreateWindowExW.Call(
		exStyle,
		uintptr(unsafe.Pointer(overlayClassPtr)),
		uintptr(unsafe.Pointer(titlePtr)),
		wsPopup,
		100, 100, 380, 240,
		0, 0, overlayHInstance, 0,
	)
	if hwnd == 0 {
		return 0, fmt.Errorf("CreateWindowExW card failed: %w", createErr)
	}

	overlayManagers.Store(hwnd, m)
	m.applyWindowDecorations(hwnd)
	m.applyOpacityOnCard(hwnd, m.settings.Opacity)
	m.applyClickThroughOnCard(hwnd, m.settings.ClickThrough)
	return hwnd, nil
}

func (m *OverlayManager) applyWindowDecorations(hwnd uintptr) {
	cornerPref := dwmwcpRound
	_, _, _ = procDwmSetWindowAttribute.Call(
		hwnd,
		uintptr(dwmwaWindowCornerPreference),
		uintptr(unsafe.Pointer(&cornerPref)),
		unsafe.Sizeof(cornerPref),
	)
	m.updateBorderColorOnCard(hwnd, m.settings.ClickThrough)
}

func (m *OverlayManager) updateBorderColorOnCard(hwnd uintptr, clickThrough bool) {
	color := dwmwaColorUnlockedBorder
	if clickThrough {
		color = dwmwaColorNone
	}
	m.setCardBorderColor(hwnd, color)
}

func (m *OverlayManager) setCardBorderColor(hwnd uintptr, color uint32) {
	_, _, _ = procDwmSetWindowAttribute.Call(
		hwnd,
		uintptr(dwmwaBorderColor),
		uintptr(unsafe.Pointer(&color)),
		unsafe.Sizeof(color),
	)
}

func (m *OverlayManager) syncCardBorderColorOnThread(card *overlayCard) {
	if card == nil || card.hwnd == 0 {
		return
	}
	isHighlighted := (m.focusedPinID != "" && card.id == m.focusedPinID) ||
		(m.highlightedPinID != "" && card.id == m.highlightedPinID) ||
		(m.draggingCardHwnd != 0 && m.draggingCardHwnd == card.hwnd)

	if isHighlighted {
		m.setCardBorderColor(card.hwnd, dwmwaColorHighlightedBorder)
		return
	}
	m.updateBorderColorOnCard(card.hwnd, m.settings.ClickThrough)
}

func (m *OverlayManager) syncAllCardBorderColorsOnThread() {
	for _, pinID := range m.cardOrder {
		m.syncCardBorderColorOnThread(m.byID[pinID])
	}
}

func (m *OverlayManager) createPinOnThread(target uintptr, settings pip.PipSettings) error {
	if target == 0 || !isValidWindow(target) {
		return fmt.Errorf("target window is no longer available")
	}
	m.settings = settings
	m.applyHotkeyOnThread(settings.ClickThroughHotkey)

	// Un-minimize without stealing focus so DWM keeps delivering live GPU frames.
	if isIconic(target) {
		_, _, _ = procShowWindow.Call(target, swShowNoActivate)
	}

	hwnd, err := m.createCardWindow()
	if err != nil {
		return err
	}

	var thumb uintptr
	hr, _, _ := procDwmRegisterThumbnail.Call(hwnd, target, uintptr(unsafe.Pointer(&thumb)))
	if int32(hr) < 0 || thumb == 0 {
		overlayManagers.Delete(hwnd)
		_, _, _ = procDestroyWindow.Call(hwnd)
		return fmt.Errorf("DwmRegisterThumbnail failed (HRESULT 0x%x)", uint32(hr))
	}

	m.nextPinSeq++
	pinID := fmt.Sprintf("pin-%d", m.nextPinSeq)
	card := &overlayCard{
		id:         pinID,
		hwnd:       hwnd,
		hThumb:     thumb,
		targetHWND: target,
	}
	card.sourceAspect = m.querySourceAspect(card)

	m.positionNewCardOnThread(card, settings)
	m.cards[hwnd] = card
	m.byID[pinID] = card
	m.cardOrder = append(m.cardOrder, pinID)
	m.focusedPinID = pinID

	m.applyOpacityOnCard(hwnd, settings.Opacity)
	m.applyClickThroughOnCard(hwnd, settings.ClickThrough)
	m.setCardVisibleOnThread(card, true)
	m.updateThumbnailOnThread(card)
	m.syncAllCardBorderColorsOnThread()
	m.syncHealthTimerOnThread()
	return nil
}

func (m *OverlayManager) positionNewCardOnThread(card *overlayCard, settings pip.PipSettings) {
	aspect := card.sourceAspect
	if aspect <= 0 {
		aspect = 16.0 / 9.0
	}

	width := int32(settings.DefaultWidthPx)
	if width < minResizeWidth {
		width = minResizeWidth
	}
	height := int32(math.Round(float64(width) / aspect))
	if height < 90 {
		height = 90
	}

	workArea, _ := getMonitorWorkArea(card.hwnd)
	existing := m.existingCardRects()
	targetRect, corner := ChooseInitialCardRect(
		width,
		height,
		workArea,
		settings.DefaultCorner,
		int32(settings.SnapMarginPx),
		existing,
	)
	card.activeCorner = corner
	_, _, _ = procSetWindowPos.Call(
		card.hwnd, hwndTopmost,
		uintptr(targetRect.Left), uintptr(targetRect.Top),
		uintptr(targetRect.Width()), uintptr(targetRect.Height()),
		swpNoActivate,
	)
}

func (m *OverlayManager) existingCardRects() []Rect {
	rects := make([]Rect, 0, len(m.cardOrder))
	for _, pinID := range m.cardOrder {
		card := m.byID[pinID]
		if card == nil {
			continue
		}
		if r, ok := getWindowRect(card.hwnd); ok {
			rects = append(rects, r)
		}
	}
	return rects
}

func (m *OverlayManager) deletePinOnThread(pinID string) {
	card := m.byID[pinID]
	if card == nil {
		return
	}
	if m.draggingCardHwnd == card.hwnd {
		m.draggingCardHwnd = 0
		m.setDragGuideActiveOnThread(false)
	}
	m.unregisterThumbnailOnThread(card)
	delete(m.byID, pinID)
	delete(m.cards, card.hwnd)
	m.removeFromOrder(pinID)

	overlayManagers.Delete(card.hwnd)
	_, _, _ = procDestroyWindow.Call(card.hwnd)

	if m.focusedPinID == pinID {
		if len(m.cardOrder) > 0 {
			m.focusedPinID = m.cardOrder[0]
		} else {
			m.focusedPinID = ""
		}
	}
	m.syncAllCardBorderColorsOnThread()
	m.syncHealthTimerOnThread()
}

func (m *OverlayManager) focusPinOnThread(pinID string) {
	if pinID == "" {
		m.focusedPinID = ""
		m.syncAllCardBorderColorsOnThread()
		return
	}
	if m.byID[pinID] != nil {
		m.focusedPinID = pinID
		m.syncAllCardBorderColorsOnThread()
	}
}

func (m *OverlayManager) setHighlightedPinOnThread(pinID string) {
	m.highlightedPinID = pinID
	m.syncAllCardBorderColorsOnThread()
}

func (m *OverlayManager) movePinOnThread(pinID string, x int, y int, snap bool, settings pip.PipSettings) {
	card := m.byID[pinID]
	if card == nil {
		return
	}
	curRect, ok := getWindowRect(card.hwnd)
	if !ok {
		return
	}
	target := Rect{
		Left:   int32(x),
		Top:    int32(y),
		Right:  int32(x) + curRect.Width(),
		Bottom: int32(y) + curRect.Height(),
	}
	card.activeCorner = pip.CornerNone
	workArea, _ := getMonitorWorkAreaForRect(target)
	margin := int32(0)
	if settings.SnapEnabled {
		margin = int32(settings.SnapMarginPx)
	}
	clamped, _ := ClampToPaddedWorkArea(target, workArea, margin)
	target = clamped
	if snap && settings.SnapEnabled {
		snapped, corner, didSnap := ComputeCornerSnap(
			clamped,
			workArea,
			int32(settings.SnapThresholdPx),
			margin,
		)
		if didSnap {
			target = snapped
			card.activeCorner = corner
		}
	}
	_, _, _ = procSetWindowPos.Call(
		card.hwnd, hwndTopmost,
		uintptr(target.Left), uintptr(target.Top), uintptr(target.Width()), uintptr(target.Height()),
		swpNoSize|swpNoActivate,
	)
	m.syncAllCardBorderColorsOnThread()
}

func (m *OverlayManager) resizePinOnThread(pinID string, width int, height int, settings pip.PipSettings) {
	card := m.byID[pinID]
	if card == nil {
		return
	}
	curRect, ok := getWindowRect(card.hwnd)
	if !ok {
		return
	}
	workArea, _ := getMonitorWorkArea(card.hwnd)
	w := int32(width)
	if w < minResizeWidth {
		w = minResizeWidth
	}
	if workArea.Width() > minResizeWidth && w > workArea.Width() {
		w = workArea.Width()
	}

	h := int32(height)
	if settings.LockAspectRatio && card.sourceAspect > 0 {
		h = int32(math.Round(float64(w) / card.sourceAspect))
	}
	if h < 60 {
		h = 60
	}
	if workArea.Height() > 60 && h > workArea.Height() {
		h = workArea.Height()
	}

	_, _, _ = procSetWindowPos.Call(
		card.hwnd, hwndTopmost,
		uintptr(curRect.Left), uintptr(curRect.Top), uintptr(w), uintptr(h),
		swpNoMove|swpNoActivate,
	)
	if card.activeCorner != "" && card.activeCorner != pip.CornerNone {
		m.snapToCornerOnThread(card, card.activeCorner)
	} else {
		margin := int32(0)
		if settings.SnapEnabled {
			margin = int32(settings.SnapMarginPx)
		}
		if nextRect, okRect := getWindowRect(card.hwnd); okRect {
			if clamped, didClamp := ClampToPaddedWorkArea(nextRect, workArea, margin); didClamp {
				_, _, _ = procSetWindowPos.Call(
					card.hwnd, hwndTopmost,
					uintptr(clamped.Left), uintptr(clamped.Top), uintptr(clamped.Width()), uintptr(clamped.Height()),
					swpNoSize|swpNoActivate,
				)
			}
		}
	}
	m.updateThumbnailOnThread(card)
	m.syncAllCardBorderColorsOnThread()
}

func (m *OverlayManager) detachAllOnThread() {
	ids := append([]string(nil), m.cardOrder...)
	for _, pinID := range ids {
		m.deletePinOnThread(pinID)
	}
}

func (m *OverlayManager) removeFromOrder(pinID string) {
	for i, id := range m.cardOrder {
		if id == pinID {
			m.cardOrder = append(m.cardOrder[:i], m.cardOrder[i+1:]...)
			return
		}
	}
}

func (m *OverlayManager) syncHealthTimerOnThread() {
	host := m.hostHwnd.Load()
	if host == 0 {
		return
	}
	if len(m.cardOrder) > 0 && !m.healthTimerActive {
		_, _, _ = procSetTimer.Call(host, healthTimerID, healthTimerMs, 0)
		m.healthTimerActive = true
	} else if len(m.cardOrder) == 0 && m.healthTimerActive {
		_, _, _ = procKillTimer.Call(host, healthTimerID)
		m.healthTimerActive = false
	}
}

func (m *OverlayManager) unregisterThumbnailOnThread(card *overlayCard) {
	if card != nil && card.hThumb != 0 {
		_, _, _ = procDwmUnregisterThumbnail.Call(card.hThumb)
		card.hThumb = 0
	}
}

func (m *OverlayManager) setCardVisibleOnThread(card *overlayCard, visible bool) {
	card.cardVisible = visible
	if visible {
		_, _, _ = procShowWindow.Call(card.hwnd, swShowNoActivate)
		_, _, _ = procSetWindowPos.Call(card.hwnd, hwndTopmost, 0, 0, 0, 0, swpNoMove|swpNoSize|swpNoActivate)
		m.updateThumbnailOnThread(card)
		return
	}
	_, _, _ = procShowWindow.Call(card.hwnd, swHide)
}

func (m *OverlayManager) applySettingsOnThread(settings pip.PipSettings) {
	prevMargin := m.settings.SnapMarginPx
	m.settings = settings
	m.applyHotkeyOnThread(settings.ClickThroughHotkey)

	for _, pinID := range m.cardOrder {
		card := m.byID[pinID]
		if card == nil {
			continue
		}
		m.applyOpacityOnCard(card.hwnd, settings.Opacity)
		m.applyClickThroughOnCard(card.hwnd, settings.ClickThrough)
		m.syncCardBorderColorOnThread(card)
		if settings.SnapMarginPx != prevMargin && card.cardVisible && card.activeCorner != "" && card.activeCorner != pip.CornerNone {
			m.snapToCornerOnThread(card, card.activeCorner)
		}
		if card.hThumb != 0 {
			m.updateThumbnailOnThread(card)
		}
	}

	if !settings.SnapEnabled && m.dragGuideActive {
		m.setDragGuideActiveOnThread(false)
	} else if m.uiGuideVisible || m.dragGuideActive {
		m.updatePaddingGuideOnThread()
	}
}

func (m *OverlayManager) applyOpacityOnCard(hwnd uintptr, opacity float64) {
	alpha := int(math.Round(opacity * 255.0))
	if alpha < 38 {
		alpha = 38
	}
	if alpha > 255 {
		alpha = 255
	}
	_, _, _ = procSetLayeredWindowAttributes.Call(hwnd, 0, uintptr(alpha), lwaAlpha)
}

func (m *OverlayManager) applyClickThroughOnCard(hwnd uintptr, enabled bool) {
	cur := getWindowLongPtr(hwnd, gwlExStyle)
	next := cur &^ wsExTransparent
	if enabled {
		next = cur | wsExTransparent
	}
	if next != cur {
		setWindowLongPtr(hwnd, gwlExStyle, next)
		_, _, _ = procSetWindowPos.Call(
			hwnd, hwndTopmost, 0, 0, 0, 0,
			swpFrameChanged|swpNoMove|swpNoSize|swpNoActivate,
		)
	}
	m.updateBorderColorOnCard(hwnd, enabled)
}

func (m *OverlayManager) applyHotkeyOnThread(spec string) {
	if spec == m.activeHotkey && m.registeredHK {
		return
	}
	host := m.hostHwnd.Load()
	if host == 0 {
		return
	}
	if m.registeredHK {
		_, _, _ = procUnregisterHotKey.Call(host, hotkeyID)
		m.registeredHK = false
		m.activeHotkey = ""
	}
	mod, vk, err := ParseHotkey(spec)
	if err != nil {
		return
	}
	ret, _, _ := procRegisterHotKey.Call(host, hotkeyID, uintptr(mod), uintptr(vk))
	if ret != 0 {
		m.registeredHK = true
		m.activeHotkey = spec
	}
}

func (m *OverlayManager) snapToCornerOnThread(card *overlayCard, corner string) {
	curRect, ok := getWindowRect(card.hwnd)
	if !ok {
		return
	}
	workArea, _ := getMonitorWorkArea(card.hwnd)
	target := CornerRect(curRect.Width(), curRect.Height(), workArea, corner, int32(m.settings.SnapMarginPx))
	card.activeCorner = corner
	_, _, _ = procSetWindowPos.Call(
		card.hwnd, hwndTopmost,
		uintptr(target.Left), uintptr(target.Top), uintptr(target.Width()), uintptr(target.Height()),
		swpNoSize|swpNoActivate,
	)
}

func (m *OverlayManager) setCropRegionOnThread(card *overlayCard, crop *pip.CropRegion) {
	if pip.IsFullCrop(crop) {
		card.cropRegion = nil
	} else {
		norm := pip.NormalizeCropRegion(*crop)
		card.cropRegion = &norm
	}
	if card.hThumb == 0 {
		return
	}

	card.sourceAspect = m.querySourceAspect(card)
	if card.cardVisible && card.sourceAspect > 0 {
		if curRect, ok := getWindowRect(card.hwnd); ok {
			width := curRect.Width()
			height := int32(math.Round(float64(width) / card.sourceAspect))
			if height < 60 {
				height = 60
			}
			_, _, _ = procSetWindowPos.Call(
				card.hwnd, hwndTopmost,
				uintptr(curRect.Left), uintptr(curRect.Top), uintptr(width), uintptr(height),
				swpNoMove|swpNoActivate,
			)
			if card.activeCorner != "" && card.activeCorner != pip.CornerNone {
				m.snapToCornerOnThread(card, card.activeCorner)
			}
		}
	}
	m.updateThumbnailOnThread(card)
}

func (m *OverlayManager) updateThumbnailOnThread(card *overlayCard) {
	if card == nil || card.hThumb == 0 {
		return
	}
	clientRect, ok := getClientRect(card.hwnd)
	if !ok {
		return
	}
	flags := dwmTnpVisible | dwmTnpRectDestination | dwmTnpSourceClientAreaOnly | dwmTnpOpacity
	var rcSrc Rect
	if srcW, srcH := m.querySourceSize(card.hThumb); srcW > 0 && srcH > 0 {
		rcSrc = ComputeSourceCropRect(srcW, srcH, card.cropRegion)
		flags |= dwmTnpRectSource
	}
	packed := packDWMThumbnailProperties(dwmThumbnailProps{
		dwFlags:               flags,
		rcDestination:         clientRect,
		rcSource:              rcSrc,
		opacity:               255,
		fVisible:              card.cardVisible,
		fSourceClientAreaOnly: m.settings.ClientAreaOnly,
	})
	_, _, _ = procDwmUpdateThumbnailProperties.Call(card.hThumb, uintptr(unsafe.Pointer(&packed[0])))
}

func (m *OverlayManager) querySourceSize(thumb uintptr) (int32, int32) {
	var sz winSize
	hr, _, _ := procDwmQueryThumbnailSourceSize.Call(thumb, uintptr(unsafe.Pointer(&sz)))
	if int32(hr) < 0 || sz.Cx <= 0 || sz.Cy <= 0 {
		return 0, 0
	}
	return sz.Cx, sz.Cy
}

func (m *OverlayManager) querySourceAspect(card *overlayCard) float64 {
	if card == nil || card.hThumb == 0 {
		return 0
	}
	srcW, srcH := m.querySourceSize(card.hThumb)
	if srcW <= 0 || srcH <= 0 {
		return 0
	}
	cropped := ComputeSourceCropRect(srcW, srcH, card.cropRegion)
	if cropped.Width() <= 0 || cropped.Height() <= 0 {
		return float64(srcW) / float64(srcH)
	}
	return float64(cropped.Width()) / float64(cropped.Height())
}

func (m *OverlayManager) snapshotLocked() pip.OverlaySnapshot {
	cards := make([]pip.CardSnapshot, 0, len(m.cardOrder))
	for _, pinID := range m.cardOrder {
		card := m.byID[pinID]
		if card == nil {
			continue
		}
		rect, _ := getWindowRect(card.hwnd)
		_, monitorName := getMonitorWorkArea(card.hwnd)
		corner := card.activeCorner
		if corner == "" {
			corner = pip.CornerNone
		}
		var cropCopy *pip.CropRegion
		if card.cropRegion != nil {
			val := *card.cropRegion
			cropCopy = &val
		}
		cards = append(cards, pip.CardSnapshot{
			ID:           card.id,
			TargetHWND:   uint64(card.targetHWND),
			CardVisible:  card.cardVisible,
			ActiveCorner: corner,
			CardRect:     rect.ToOverlayRect(),
			MonitorName:  monitorName,
			CropRegion:   cropCopy,
			SourceAspect: card.sourceAspect,
		})
	}
	return pip.OverlaySnapshot{
		Cards:        cards,
		FocusedPinID: m.focusedPinID,
	}
}

func (m *OverlayManager) emitLiveGeometryThrottled() {
	now := time.Now()
	if now.Sub(m.lastLiveEmit) < 33*time.Millisecond {
		return
	}
	m.lastLiveEmit = now
	m.emitStateChange()
}

func (m *OverlayManager) emitStateChange() {
	m.mu.RLock()
	listener := m.stateListener
	m.mu.RUnlock()
	if listener != nil {
		snap := m.snapshotLocked()
		go listener(snap)
	}
}
