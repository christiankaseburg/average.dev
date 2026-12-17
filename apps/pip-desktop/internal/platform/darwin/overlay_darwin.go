//go:build darwin

package darwin

/*
#include <stdlib.h>
#include "darwin_cgo.h"
*/
import "C"
import (
	"fmt"
	"math"
	"sync"
	"sync/atomic"
	"time"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	baseBorderHitPx int32 = 8
	minResizeWidth  int32 = 160
	healthInterval        = 500 * time.Millisecond
)

type darwinCard struct {
	id             string
	ref            unsafe.Pointer
	targetWindowID uint64
	cardVisible    bool
	activeCorner   string
	sourceAspect   float64
	cropRegion     *pip.CropRegion
	rect           overlay.Rect
}

var (
	nextDarwinMgrToken atomic.Uint64
	darwinManagers     sync.Map // map[uint64]*OverlayManager
)

// OverlayManager hosts macOS ScreenCaptureKit + NSPanel Picture-in-Picture overlay cards.
type OverlayManager struct {
	mu               sync.Mutex
	guideMu          sync.Mutex
	mgrToken         uint64
	guideRef         unsafe.Pointer
	uiGuideVisible   bool
	dragGuideActive  bool
	draggingPinID    string
	guideShown       bool
	cards            map[string]*darwinCard
	cardOrder        []string
	focusedPinID     string
	highlightedPinID string
	nextPinSeq       uint64
	lastLiveEmit     time.Time
	settings         pip.PipSettings
	stateListener    func(pip.OverlaySnapshot)
	stopCh           chan struct{}
	doneCh           chan struct{}
	closeOnce        sync.Once
}

// NewOverlayManager constructs the macOS OverlayManager and starts the target-window health monitor.
func NewOverlayManager(initial pip.PipSettings) (*OverlayManager, error) {
	token := nextDarwinMgrToken.Add(1)
	mgr := &OverlayManager{
		mgrToken: token,
		cards:    make(map[string]*darwinCard),
		settings: initial,
		stopCh:   make(chan struct{}),
		doneCh:   make(chan struct{}),
	}
	darwinManagers.Store(token, mgr)
	go mgr.healthLoop()
	return mgr, nil
}

// SetStateListener registers a callback invoked when drag/resize/close mutates card state.
func (m *OverlayManager) SetStateListener(fn func(pip.OverlaySnapshot)) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.stateListener = fn
}

// SetHotkeyListener is retained to satisfy pip.OverlayController; global hotkeys are handled by WailsHotkeyManager.
func (m *OverlayManager) SetHotkeyListener(_ func()) {}

// ListMonitors enumerates connected macOS displays in top-left virtual screen coordinates.
func (m *OverlayManager) ListMonitors() ([]pip.MonitorInfo, error) {
	monitors, _, err := queryDarwinMonitors()
	return monitors, err
}

// CreatePin creates a ScreenCaptureKit-backed floating NSPanel overlay card for targetWindowID.
func (m *OverlayManager) CreatePin(targetWindowID uint64, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	if targetWindowID == 0 || !bool(C.peekbox_darwin_is_window_alive(C.uint64_t(targetWindowID))) {
		return m.Snapshot(), fmt.Errorf("target window is no longer available")
	}

	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		return m.Snapshot(), err
	}
	workArea := primaryWorkArea(monitors)

	m.mu.Lock()
	m.settings = settings
	m.nextPinSeq++
	pinID := fmt.Sprintf("pin-%d", m.nextPinSeq)
	existing := m.existingCardRectsLocked()
	m.mu.Unlock()

	width := int32(settings.DefaultWidthPx)
	if width < minResizeWidth {
		width = minResizeWidth
	}
	initH := int32(math.Round(float64(width) / (16.0 / 9.0)))
	targetRect, corner := overlay.ChooseInitialCardRect(
		width,
		initH,
		workArea,
		settings.DefaultCorner,
		int32(settings.SnapMarginPx),
		existing,
	)
	ax, ay, aw, ah := TopLeftRectToAppKit(targetRect, primaryH)

	cPinID := C.CString(pinID)
	defer C.free(unsafe.Pointer(cPinID))
	var cErr *C.char
	cardRef := C.peekbox_darwin_card_create(
		C.uint64_t(m.mgrToken),
		cPinID,
		C.uint64_t(targetWindowID),
		C.double(ax),
		C.double(ay),
		C.double(aw),
		C.double(ah),
		&cErr,
	)
	if cardRef == nil {
		msg := "failed to create macOS overlay card"
		if cErr != nil {
			msg = C.GoString(cErr)
			C.free(unsafe.Pointer(cErr))
		}
		return m.Snapshot(), fmt.Errorf("%s", msg)
	}

	aspect := float64(C.peekbox_darwin_card_get_source_aspect(cardRef))
	if aspect <= 0 {
		aspect = 16.0 / 9.0
	}
	actualH := int32(math.Round(float64(width) / aspect))
	if actualH < 90 {
		actualH = 90
	}
	adjustedRect, actualCorner := overlay.ChooseInitialCardRect(
		width,
		actualH,
		workArea,
		corner,
		int32(settings.SnapMarginPx),
		existing,
	)
	adjX, adjY, adjW, adjH := TopLeftRectToAppKit(adjustedRect, primaryH)
	C.peekbox_darwin_card_set_frame(cardRef, C.double(adjX), C.double(adjY), C.double(adjW), C.double(adjH))
	C.peekbox_darwin_card_set_opacity(cardRef, C.double(settings.Opacity))
	C.peekbox_darwin_card_set_click_through(cardRef, C.bool(settings.ClickThrough))
	C.peekbox_darwin_card_set_visible(cardRef, C.bool(true))

	card := &darwinCard{
		id:             pinID,
		ref:            cardRef,
		targetWindowID: targetWindowID,
		cardVisible:    true,
		activeCorner:   actualCorner,
		sourceAspect:   aspect,
		rect:           adjustedRect,
	}

	m.mu.Lock()
	m.cards[pinID] = card
	m.cardOrder = append(m.cardOrder, pinID)
	m.focusedPinID = pinID
	snap := m.snapshotLocked(monitors)
	borderUpdates := m.borderUpdatesLocked()
	m.mu.Unlock()

	applyBorderUpdates(borderUpdates, settings.ClickThrough)
	return snap, nil
}

// DeletePin stops ScreenCaptureKit streaming and destroys the card identified by pinID.
func (m *OverlayManager) DeletePin(pinID string) (pip.OverlaySnapshot, error) {
	m.mu.Lock()
	card := m.cards[pinID]
	if card == nil {
		m.mu.Unlock()
		return m.Snapshot(), nil
	}
	delete(m.cards, pinID)
	m.removeFromOrderLocked(pinID)
	if m.focusedPinID == pinID {
		if len(m.cardOrder) > 0 {
			m.focusedPinID = m.cardOrder[0]
		} else {
			m.focusedPinID = ""
		}
	}
	if m.draggingPinID == pinID {
		m.draggingPinID = ""
		m.dragGuideActive = false
	}
	clickThrough := m.settings.ClickThrough
	borderUpdates := m.borderUpdatesLocked()
	m.mu.Unlock()

	C.peekbox_darwin_card_destroy(card.ref)
	applyBorderUpdates(borderUpdates, clickThrough)
	return m.Snapshot(), nil
}

// FocusPin sets the active focused card (or clears focus when empty).
func (m *OverlayManager) FocusPin(pinID string) (pip.OverlaySnapshot, error) {
	m.mu.Lock()
	if pinID == "" || m.cards[pinID] != nil {
		m.focusedPinID = pinID
	}
	clickThrough := m.settings.ClickThrough
	borderUpdates := m.borderUpdatesLocked()
	m.mu.Unlock()

	applyBorderUpdates(borderUpdates, clickThrough)
	return m.Snapshot(), nil
}

// SetHighlightedPin temporarily highlights pinID's border while pressed in the UI.
func (m *OverlayManager) SetHighlightedPin(pinID string) error {
	m.mu.Lock()
	m.highlightedPinID = pinID
	clickThrough := m.settings.ClickThrough
	borderUpdates := m.borderUpdatesLocked()
	m.mu.Unlock()

	applyBorderUpdates(borderUpdates, clickThrough)
	return nil
}

// DetachAll destroys all active overlay cards.
func (m *OverlayManager) DetachAll() (pip.OverlaySnapshot, error) {
	m.mu.Lock()
	refs := make([]unsafe.Pointer, 0, len(m.cardOrder))
	for _, id := range m.cardOrder {
		if c := m.cards[id]; c != nil {
			refs = append(refs, c.ref)
		}
	}
	clear(m.cards)
	m.cardOrder = nil
	m.focusedPinID = ""
	m.draggingPinID = ""
	m.dragGuideActive = false
	m.mu.Unlock()

	for _, ref := range refs {
		C.peekbox_darwin_card_destroy(ref)
	}
	return m.Snapshot(), nil
}

// SetCardVisible shows or hides the overlay card identified by pinID.
func (m *OverlayManager) SetCardVisible(pinID string, visible bool) (pip.OverlaySnapshot, error) {
	m.mu.Lock()
	card := m.cards[pinID]
	var ref unsafe.Pointer
	if card != nil {
		card.cardVisible = visible
		ref = card.ref
	}
	m.mu.Unlock()

	if ref != nil {
		C.peekbox_darwin_card_set_visible(ref, C.bool(visible))
	}
	return m.Snapshot(), nil
}

// ApplySettings updates opacity, click-through, and corner padding across all cards.
func (m *OverlayManager) ApplySettings(settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		monitors = nil
		primaryH = 1080
	}

	type cardUpdate struct {
		ref    unsafe.Pointer
		rect   overlay.Rect
		reSnap bool
	}

	m.mu.Lock()
	prevMargin := m.settings.SnapMarginPx
	m.settings = settings
	updates := make([]cardUpdate, 0, len(m.cardOrder))
	for _, id := range m.cardOrder {
		card := m.cards[id]
		if card == nil {
			continue
		}
		upd := cardUpdate{ref: card.ref, rect: card.rect}
		if settings.SnapMarginPx != prevMargin && card.cardVisible && card.activeCorner != "" && card.activeCorner != pip.CornerNone {
			workArea := workAreaForRect(monitors, card.rect)
			card.rect = overlay.CornerRect(card.rect.Width(), card.rect.Height(), workArea, card.activeCorner, int32(settings.SnapMarginPx))
			upd.rect = card.rect
			upd.reSnap = true
		}
		updates = append(updates, upd)
	}
	borderUpdates := m.borderUpdatesLocked()
	showGuide := m.uiGuideVisible || m.dragGuideActive
	anchorRect := m.guideAnchorRectLocked(monitors)
	m.mu.Unlock()

	for _, upd := range updates {
		C.peekbox_darwin_card_set_opacity(upd.ref, C.double(settings.Opacity))
		C.peekbox_darwin_card_set_click_through(upd.ref, C.bool(settings.ClickThrough))
		if upd.reSnap {
			ax, ay, aw, ah := TopLeftRectToAppKit(upd.rect, primaryH)
			C.peekbox_darwin_card_set_frame(upd.ref, C.double(ax), C.double(ay), C.double(aw), C.double(ah))
		}
	}
	applyBorderUpdates(borderUpdates, settings.ClickThrough)
	if !settings.SnapEnabled && !m.uiGuideVisible {
		m.syncPaddingGuide(false, anchorRect, primaryH, int32(settings.SnapMarginPx))
	} else if showGuide {
		m.syncPaddingGuide(true, anchorRect, primaryH, int32(settings.SnapMarginPx))
	}
	return m.Snapshot(), nil
}

// SnapToCorner snaps pinID to the specified corner of its current monitor.
func (m *OverlayManager) SnapToCorner(pinID string, corner string, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		return m.Snapshot(), err
	}

	m.mu.Lock()
	m.settings = settings
	card := m.cards[pinID]
	if card == nil {
		m.mu.Unlock()
		return m.Snapshot(), nil
	}
	workArea := workAreaForRect(monitors, card.rect)
	target := overlay.CornerRect(card.rect.Width(), card.rect.Height(), workArea, corner, int32(settings.SnapMarginPx))
	card.rect = target
	card.activeCorner = corner
	m.focusedPinID = pinID
	ref := card.ref
	borderUpdates := m.borderUpdatesLocked()
	snap := m.snapshotLocked(monitors)
	m.mu.Unlock()

	ax, ay, aw, ah := TopLeftRectToAppKit(target, primaryH)
	C.peekbox_darwin_card_set_frame(ref, C.double(ax), C.double(ay), C.double(aw), C.double(ah))
	applyBorderUpdates(borderUpdates, settings.ClickThrough)
	return snap, nil
}

// MovePin repositions pinID to (x, y) in unified top-left display coordinates.
func (m *OverlayManager) MovePin(pinID string, x int, y int, snap bool, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		return m.Snapshot(), err
	}

	m.mu.Lock()
	m.settings = settings
	card := m.cards[pinID]
	if card == nil {
		m.mu.Unlock()
		return m.Snapshot(), nil
	}
	target := overlay.Rect{
		Left:   int32(x),
		Top:    int32(y),
		Right:  int32(x) + card.rect.Width(),
		Bottom: int32(y) + card.rect.Height(),
	}
	card.activeCorner = pip.CornerNone
	workArea := workAreaForRect(monitors, target)
	margin := int32(0)
	if settings.SnapEnabled {
		margin = int32(settings.SnapMarginPx)
	}
	clamped, _ := overlay.ClampToPaddedWorkArea(target, workArea, margin)
	target = clamped
	if snap && settings.SnapEnabled {
		if snapped, corner, didSnap := overlay.ComputeCornerSnap(clamped, workArea, int32(settings.SnapThresholdPx), margin); didSnap {
			target = snapped
			card.activeCorner = corner
		}
	}
	card.rect = target
	ref := card.ref
	borderUpdates := m.borderUpdatesLocked()
	snapshot := m.snapshotLocked(monitors)
	m.mu.Unlock()

	ax, ay, aw, ah := TopLeftRectToAppKit(target, primaryH)
	C.peekbox_darwin_card_set_frame(ref, C.double(ax), C.double(ay), C.double(aw), C.double(ah))
	applyBorderUpdates(borderUpdates, settings.ClickThrough)
	return snapshot, nil
}

// ResizePin updates width and height of pinID, respecting aspect lock and monitor bounds.
func (m *OverlayManager) ResizePin(pinID string, width int, height int, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		return m.Snapshot(), err
	}

	m.mu.Lock()
	m.settings = settings
	card := m.cards[pinID]
	if card == nil {
		m.mu.Unlock()
		return m.Snapshot(), nil
	}
	workArea := workAreaForRect(monitors, card.rect)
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

	next := overlay.Rect{
		Left:   card.rect.Left,
		Top:    card.rect.Top,
		Right:  card.rect.Left + w,
		Bottom: card.rect.Top + h,
	}
	if card.activeCorner != "" && card.activeCorner != pip.CornerNone {
		next = overlay.CornerRect(w, h, workArea, card.activeCorner, int32(settings.SnapMarginPx))
	} else {
		margin := int32(0)
		if settings.SnapEnabled {
			margin = int32(settings.SnapMarginPx)
		}
		if clamped, didClamp := overlay.ClampToPaddedWorkArea(next, workArea, margin); didClamp {
			next = clamped
		}
	}
	card.rect = next
	ref := card.ref
	borderUpdates := m.borderUpdatesLocked()
	snapshot := m.snapshotLocked(monitors)
	m.mu.Unlock()

	ax, ay, aw, ah := TopLeftRectToAppKit(next, primaryH)
	C.peekbox_darwin_card_set_frame(ref, C.double(ax), C.double(ay), C.double(aw), C.double(ah))
	applyBorderUpdates(borderUpdates, settings.ClickThrough)
	return snapshot, nil
}

// SetCropRegion applies a normalized crop box (or clears when nil/full) to pinID's ScreenCaptureKit stream.
func (m *OverlayManager) SetCropRegion(pinID string, crop *pip.CropRegion) (pip.OverlaySnapshot, error) {
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		return m.Snapshot(), err
	}

	m.mu.Lock()
	card := m.cards[pinID]
	if card == nil {
		m.mu.Unlock()
		return m.Snapshot(), nil
	}
	fullCrop := pip.IsFullCrop(crop)
	var norm pip.CropRegion
	if fullCrop {
		card.cropRegion = nil
		norm = pip.CropRegion{X: 0, Y: 0, Width: 1, Height: 1}
	} else {
		norm = pip.NormalizeCropRegion(*crop)
		card.cropRegion = &norm
	}
	ref := card.ref
	m.mu.Unlock()

	var cAspect C.double
	C.peekbox_darwin_card_set_crop(
		ref,
		C.double(norm.X),
		C.double(norm.Y),
		C.double(norm.Width),
		C.double(norm.Height),
		C.bool(fullCrop),
		&cAspect,
	)

	m.mu.Lock()
	card = m.cards[pinID]
	if card != nil && cAspect > 0 {
		card.sourceAspect = float64(cAspect)
		if card.cardVisible {
			w := card.rect.Width()
			h := int32(math.Round(float64(w) / card.sourceAspect))
			if h < 60 {
				h = 60
			}
			workArea := workAreaForRect(monitors, card.rect)
			if card.activeCorner != "" && card.activeCorner != pip.CornerNone {
				card.rect = overlay.CornerRect(w, h, workArea, card.activeCorner, int32(m.settings.SnapMarginPx))
			} else {
				card.rect = overlay.Rect{
					Left:   card.rect.Left,
					Top:    card.rect.Top,
					Right:  card.rect.Left + w,
					Bottom: card.rect.Top + h,
				}
			}
			ax, ay, aw, ah := TopLeftRectToAppKit(card.rect, primaryH)
			updatedRef := card.ref
			m.mu.Unlock()
			C.peekbox_darwin_card_set_frame(updatedRef, C.double(ax), C.double(ay), C.double(aw), C.double(ah))
			return m.Snapshot(), nil
		}
	}
	m.mu.Unlock()
	return m.Snapshot(), nil
}

// SetPaddingGuideVisible shows or hides the safe-area margin guide overlay on the active display.
func (m *OverlayManager) SetPaddingGuideVisible(visible bool) error {
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		return err
	}

	m.mu.Lock()
	m.uiGuideVisible = visible
	show := m.uiGuideVisible || m.dragGuideActive
	workArea := m.guideAnchorRectLocked(monitors)
	margin := int32(m.settings.SnapMarginPx)
	m.mu.Unlock()

	m.syncPaddingGuide(show, workArea, primaryH, margin)
	return nil
}

// Snapshot returns the current overlay geometry and focus state.
func (m *OverlayManager) Snapshot() pip.OverlaySnapshot {
	monitors, _, _ := queryDarwinMonitors()
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.snapshotLocked(monitors)
}

// Close destroys all cards, guide window, and stops the health check worker.
func (m *OverlayManager) Close() error {
	m.closeOnce.Do(func() {
		close(m.stopCh)
		<-m.doneCh
		_, _ = m.DetachAll()
		m.guideMu.Lock()
		if m.guideRef != nil {
			C.peekbox_darwin_guide_destroy(m.guideRef)
			m.guideRef = nil
		}
		m.guideShown = false
		m.guideMu.Unlock()
		darwinManagers.Delete(m.mgrToken)
	})
	return nil
}

func (m *OverlayManager) healthLoop() {
	defer close(m.doneCh)
	ticker := time.NewTicker(healthInterval)
	defer ticker.Stop()

	for {
		select {
		case <-m.stopCh:
			return
		case <-ticker.C:
			m.checkTargetWindows()
		}
	}
}

func (m *OverlayManager) checkTargetWindows() {
	m.mu.Lock()
	type targetEntry struct {
		pinID    string
		windowID uint64
	}
	entries := make([]targetEntry, 0, len(m.cardOrder))
	for _, id := range m.cardOrder {
		if card := m.cards[id]; card != nil {
			entries = append(entries, targetEntry{pinID: id, windowID: card.targetWindowID})
		}
	}
	m.mu.Unlock()

	dirty := false
	for _, entry := range entries {
		if !bool(C.peekbox_darwin_is_window_alive(C.uint64_t(entry.windowID))) {
			_, _ = m.DeletePin(entry.pinID)
			dirty = true
		}
	}
	if dirty {
		m.emitStateChange()
	}
}

func (m *OverlayManager) emitLiveGeometryThrottled() {
	now := time.Now()
	m.mu.Lock()
	if now.Sub(m.lastLiveEmit) < 33*time.Millisecond {
		m.mu.Unlock()
		return
	}
	m.lastLiveEmit = now
	m.mu.Unlock()
	m.emitStateChange()
}

func (m *OverlayManager) emitStateChange() {
	m.mu.Lock()
	listener := m.stateListener
	m.mu.Unlock()
	if listener != nil {
		snap := m.Snapshot()
		go listener(snap)
	}
}

func (m *OverlayManager) existingCardRectsLocked() []overlay.Rect {
	rects := make([]overlay.Rect, 0, len(m.cardOrder))
	for _, id := range m.cardOrder {
		if c := m.cards[id]; c != nil {
			rects = append(rects, c.rect)
		}
	}
	return rects
}

func (m *OverlayManager) removeFromOrderLocked(pinID string) {
	for i, id := range m.cardOrder {
		if id == pinID {
			m.cardOrder = append(m.cardOrder[:i], m.cardOrder[i+1:]...)
			return
		}
	}
}

type borderUpdate struct {
	ref         unsafe.Pointer
	highlighted bool
}

func (m *OverlayManager) borderUpdatesLocked() []borderUpdate {
	updates := make([]borderUpdate, 0, len(m.cardOrder))
	for _, id := range m.cardOrder {
		card := m.cards[id]
		if card == nil {
			continue
		}
		highlighted := (m.focusedPinID != "" && id == m.focusedPinID) ||
			(m.highlightedPinID != "" && id == m.highlightedPinID) ||
			(m.draggingPinID != "" && id == m.draggingPinID)
		updates = append(updates, borderUpdate{ref: card.ref, highlighted: highlighted})
	}
	return updates
}

func applyBorderUpdates(updates []borderUpdate, clickThrough bool) {
	for _, u := range updates {
		C.peekbox_darwin_card_set_border(u.ref, C.bool(u.highlighted), C.bool(clickThrough))
	}
}

func (m *OverlayManager) guideAnchorRectLocked(monitors []pip.MonitorInfo) overlay.Rect {
	if m.draggingPinID != "" {
		if c := m.cards[m.draggingPinID]; c != nil {
			return workAreaForRect(monitors, c.rect)
		}
	}
	if m.focusedPinID != "" {
		if c := m.cards[m.focusedPinID]; c != nil {
			return workAreaForRect(monitors, c.rect)
		}
	}
	if len(m.cardOrder) > 0 {
		if c := m.cards[m.cardOrder[0]]; c != nil {
			return workAreaForRect(monitors, c.rect)
		}
	}
	return primaryWorkArea(monitors)
}

func (m *OverlayManager) snapshotLocked(monitors []pip.MonitorInfo) pip.OverlaySnapshot {
	cards := make([]pip.CardSnapshot, 0, len(m.cardOrder))
	for _, pinID := range m.cardOrder {
		card := m.cards[pinID]
		if card == nil {
			continue
		}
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
			ID:             card.id,
			TargetWindowID: card.targetWindowID,
			CardVisible:    card.cardVisible,
			ActiveCorner:   corner,
			CardRect:       card.rect.ToOverlayRect(),
			MonitorName:    monitorNameForRect(monitors, card.rect),
			CropRegion:     cropCopy,
			SourceAspect:   card.sourceAspect,
		})
	}
	return pip.OverlaySnapshot{
		Cards:        cards,
		FocusedPinID: m.focusedPinID,
	}
}

func queryDarwinMonitors() ([]pip.MonitorInfo, float64, error) {
	var rawPtr *C.PeekBoxDarwinMonitorInfo
	var count C.int
	var primaryH C.double
	if rc := C.peekbox_darwin_list_monitors(&rawPtr, &count, &primaryH); rc != 0 {
		return nil, 1080, fmt.Errorf("NSScreen enumeration failed")
	}
	defer C.peekbox_darwin_free_monitors(rawPtr, count)

	rawSlice := unsafe.Slice(rawPtr, int(count))
	monitors := make([]pip.MonitorInfo, 0, len(rawSlice))
	ph := float64(primaryH)
	for _, m := range rawSlice {
		bounds := AppKitRectToTopLeft(float64(m.x), float64(m.y), float64(m.width), float64(m.height), ph)
		work := AppKitRectToTopLeft(float64(m.workX), float64(m.workY), float64(m.workWidth), float64(m.workHeight), ph)
		monitors = append(monitors, pip.MonitorInfo{
			DeviceName: C.GoString(m.deviceName),
			Bounds:     bounds.ToOverlayRect(),
			WorkArea:   work.ToOverlayRect(),
			IsPrimary:  bool(m.isPrimary),
		})
	}
	return monitors, ph, nil
}

func overlayRectToInternal(r pip.OverlayRect) overlay.Rect {
	return overlay.Rect{
		Left:   int32(r.X),
		Top:    int32(r.Y),
		Right:  int32(r.X + r.Width),
		Bottom: int32(r.Y + r.Height),
	}
}

func primaryWorkArea(monitors []pip.MonitorInfo) overlay.Rect {
	for _, mon := range monitors {
		if mon.IsPrimary {
			return overlayRectToInternal(mon.WorkArea)
		}
	}
	if len(monitors) > 0 {
		return overlayRectToInternal(monitors[0].WorkArea)
	}
	return overlay.Rect{Left: 0, Top: 25, Right: 1920, Bottom: 1080}
}

func workAreaForRect(monitors []pip.MonitorInfo, rect overlay.Rect) overlay.Rect {
	cx := (rect.Left + rect.Right) / 2
	cy := (rect.Top + rect.Bottom) / 2
	for _, mon := range monitors {
		b := overlayRectToInternal(mon.Bounds)
		if cx >= b.Left && cx < b.Right && cy >= b.Top && cy < b.Bottom {
			return overlayRectToInternal(mon.WorkArea)
		}
	}
	return primaryWorkArea(monitors)
}

func monitorNameForRect(monitors []pip.MonitorInfo, rect overlay.Rect) string {
	cx := (rect.Left + rect.Right) / 2
	cy := (rect.Top + rect.Bottom) / 2
	for _, mon := range monitors {
		b := overlayRectToInternal(mon.Bounds)
		if cx >= b.Left && cx < b.Right && cy >= b.Top && cy < b.Bottom {
			return mon.DeviceName
		}
	}
	if len(monitors) > 0 {
		return monitors[0].DeviceName
	}
	return ""
}

func lookupDarwinManager(token uint64) *OverlayManager {
	if raw, ok := darwinManagers.Load(token); ok {
		if mgr, valid := raw.(*OverlayManager); valid {
			return mgr
		}
	}
	return nil
}

func hitRegionToResizeEdge(region overlay.HitRegion) overlay.ResizeEdge {
	switch region {
	case overlay.HitLeft:
		return overlay.EdgeLeft
	case overlay.HitRight:
		return overlay.EdgeRight
	case overlay.HitTop:
		return overlay.EdgeTop
	case overlay.HitTopLeft:
		return overlay.EdgeTopLeft
	case overlay.HitTopRight:
		return overlay.EdgeTopRight
	case overlay.HitBottom:
		return overlay.EdgeBottom
	case overlay.HitBottomLeft:
		return overlay.EdgeBottomLeft
	default:
		return overlay.EdgeBottomRight
	}
}

//export goDarwinOverlayHitTest
func goDarwinOverlayHitTest(mgrToken C.uint64_t, cPinID *C.char, screenX C.double, screenY C.double) C.int {
	mgr := lookupDarwinManager(uint64(mgrToken))
	if mgr == nil {
		return C.int(overlay.HitTransparent)
	}
	pinID := C.GoString(cPinID)
	monitors, primaryH, err := queryDarwinMonitors()
	if err != nil {
		primaryH = 1080
		monitors = nil
	}
	_ = monitors

	mgr.mu.Lock()
	defer mgr.mu.Unlock()
	if mgr.settings.ClickThrough {
		return C.int(overlay.HitTransparent)
	}
	card := mgr.cards[pinID]
	if card == nil {
		return C.int(overlay.HitMove)
	}
	// Convert AppKit bottom-left cursor (screenX, screenY) to top-left display coordinates.
	topLeftY := int32(math.Round(primaryH - float64(screenY)))
	topLeftX := int32(math.Round(float64(screenX)))
	return C.int(overlay.HitTestBorder(topLeftX, topLeftY, card.rect, baseBorderHitPx))
}

//export goDarwinOverlayDragBegin
func goDarwinOverlayDragBegin(mgrToken C.uint64_t, cPinID *C.char, hitRegion C.int) {
	mgr := lookupDarwinManager(uint64(mgrToken))
	if mgr == nil {
		return
	}
	pinID := C.GoString(cPinID)
	monitors, primaryH, _ := queryDarwinMonitors()

	mgr.mu.Lock()
	mgr.draggingPinID = pinID
	mgr.focusedPinID = pinID
	showGuide := overlay.HitRegion(hitRegion) == overlay.HitMove && mgr.settings.SnapEnabled
	mgr.dragGuideActive = showGuide
	anchor := mgr.guideAnchorRectLocked(monitors)
	margin := int32(mgr.settings.SnapMarginPx)
	clickThrough := mgr.settings.ClickThrough
	borderUpdates := mgr.borderUpdatesLocked()
	mgr.mu.Unlock()

	applyBorderUpdates(borderUpdates, clickThrough)
	if showGuide {
		mgr.syncPaddingGuide(true, anchor, primaryH, margin)
	}
}

//export goDarwinOverlayDragStep
func goDarwinOverlayDragStep(
	mgrToken C.uint64_t,
	cPinID *C.char,
	hitRegion C.int,
	inX C.double,
	inY C.double,
	inW C.double,
	inH C.double,
	outX *C.double,
	outY *C.double,
	outW *C.double,
	outH *C.double,
) {
	mgr := lookupDarwinManager(uint64(mgrToken))
	if mgr == nil {
		return
	}
	pinID := C.GoString(cPinID)
	monitors, primaryH, _ := queryDarwinMonitors()
	proposed := AppKitRectToTopLeft(float64(inX), float64(inY), float64(inW), float64(inH), primaryH)

	mgr.mu.Lock()
	card := mgr.cards[pinID]
	if card == nil {
		mgr.mu.Unlock()
		return
	}
	region := overlay.HitRegion(hitRegion)
	if region != overlay.HitMove {
		if mgr.settings.LockAspectRatio && card.sourceAspect > 0 {
			proposed = overlay.ApplyAspectRatioSizing(proposed, hitRegionToResizeEdge(region), card.sourceAspect, minResizeWidth)
		} else {
			w := max(minResizeWidth, proposed.Width())
			h := max(int32(60), proposed.Height())
			proposed.Right = proposed.Left + w
			proposed.Bottom = proposed.Top + h
		}
	}
	card.rect = proposed
	mgr.mu.Unlock()

	ax, ay, aw, ah := TopLeftRectToAppKit(proposed, primaryH)
	*outX = C.double(ax)
	*outY = C.double(ay)
	*outW = C.double(aw)
	*outH = C.double(ah)
	_ = monitors
	mgr.emitLiveGeometryThrottled()
}

//export goDarwinOverlayDragEnd
func goDarwinOverlayDragEnd(
	mgrToken C.uint64_t,
	cPinID *C.char,
	inX C.double,
	inY C.double,
	inW C.double,
	inH C.double,
	outX *C.double,
	outY *C.double,
	outW *C.double,
	outH *C.double,
) {
	mgr := lookupDarwinManager(uint64(mgrToken))
	if mgr == nil {
		return
	}
	pinID := C.GoString(cPinID)
	monitors, primaryH, _ := queryDarwinMonitors()
	cur := AppKitRectToTopLeft(float64(inX), float64(inY), float64(inW), float64(inH), primaryH)

	mgr.mu.Lock()
	mgr.draggingPinID = ""
	mgr.dragGuideActive = false
	showGuide := mgr.uiGuideVisible
	anchor := mgr.guideAnchorRectLocked(monitors)
	margin := int32(mgr.settings.SnapMarginPx)
	clickThrough := mgr.settings.ClickThrough

	card := mgr.cards[pinID]
	if card != nil {
		mgr.focusedPinID = pinID
		card.activeCorner = pip.CornerNone
		if mgr.settings.SnapEnabled {
			workArea := workAreaForRect(monitors, cur)
			clamped, _ := overlay.ClampToPaddedWorkArea(cur, workArea, margin)
			cur = clamped
			if snapped, corner, didSnap := overlay.ComputeCornerSnap(cur, workArea, int32(mgr.settings.SnapThresholdPx), margin); didSnap {
				cur = snapped
				card.activeCorner = corner
			}
		}
		card.rect = cur
	}
	borderUpdates := mOrNil(mgr)
	mgr.mu.Unlock()

	mgr.syncPaddingGuide(showGuide, anchor, primaryH, margin)
	applyBorderUpdates(borderUpdates, clickThrough)

	ax, ay, aw, ah := TopLeftRectToAppKit(cur, primaryH)
	*outX = C.double(ax)
	*outY = C.double(ay)
	*outW = C.double(aw)
	*outH = C.double(ah)
	mgr.emitStateChange()
}

func mOrNil(mgr *OverlayManager) []borderUpdate {
	return mgr.borderUpdatesLocked()
}
