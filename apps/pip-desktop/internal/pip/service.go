package pip

import (
	"fmt"
	"sync"
)

// Service coordinates window discovery, settings persistence, platform checks, and live Picture-in-Picture overlays.
type Service struct {
	mu            sync.RWMutex
	store         SettingsStore
	enumerator    WindowEnumerator
	overlay       OverlayController
	startup       StartupManager
	checker       RequirementChecker
	perms         PermissionManager
	hotkeys       HotkeyManager
	bus           *StateBus
	pinnedWindows map[string]WindowInfo
	focusedPinID  string
}

// NewService constructs a Service and hooks overlay state & hotkey callbacks.
func NewService(
	store SettingsStore,
	enumerator WindowEnumerator,
	overlay OverlayController,
	bus *StateBus,
) *Service {
	svc := &Service{
		store:         store,
		enumerator:    enumerator,
		overlay:       overlay,
		bus:           bus,
		pinnedWindows: make(map[string]WindowInfo),
	}

	if overlay != nil {
		overlay.SetStateListener(svc.handleOverlaySnapshot)
		overlay.SetHotkeyListener(func() {
			_, _ = svc.ToggleClickThrough()
		})
	}
	return svc
}

// ConfigureStartup attaches an OS login startup manager and syncs initial startup state into settings.
func ConfigureStartup(s *Service, mgr StartupManager) {
	if s == nil {
		return
	}
	s.mu.Lock()
	s.startup = mgr
	s.mu.Unlock()

	if mgr == nil {
		return
	}
	enabled, err := mgr.IsEnabled()
	if err != nil {
		return
	}
	if enabled != s.store.Get().StartAtStartup {
		_, _ = s.store.ApplyPatch(SettingsPatch{StartAtStartup: &enabled})
	}
}

// ConfigurePlatform attaches OS requirement checking and permission management adapters to s.
func ConfigurePlatform(s *Service, checker RequirementChecker, perms PermissionManager) {
	if s == nil {
		return
	}
	s.mu.Lock()
	s.checker = checker
	s.perms = perms
	s.mu.Unlock()
}

// ConfigureHotkeys attaches a cross-platform global hotkey manager and registers the saved shortcut.
func ConfigureHotkeys(s *Service, hotkeys HotkeyManager) {
	if s == nil {
		return
	}
	s.mu.Lock()
	s.hotkeys = hotkeys
	s.mu.Unlock()

	if hotkeys == nil || s.store == nil {
		return
	}
	_ = hotkeys.Sync(s.store.Get().ClickThroughHotkey, func() {
		_, _ = s.ToggleClickThrough()
	})
}

// GetPlatformInfo evaluates host OS support, capabilities, and capture consent state.
func (s *Service) GetPlatformInfo() PlatformInfo {
	s.mu.RLock()
	checker := s.checker
	perms := s.perms
	s.mu.RUnlock()

	if checker == nil {
		return PlatformInfo{
			OS:                        "unknown",
			IsSupported:               true,
			SupportsTitlebarExclusion: true,
			SupportsClickThrough:      true,
			SupportsGlobalHotkey:      true,
			HasScreenCaptureConsent:   true,
		}
	}

	info := checker.CheckRequirements()
	if perms != nil && info.RequiresScreenCaptureConsent {
		info.HasScreenCaptureConsent = perms.HasScreenCapturePermission()
	}
	return info
}

// RequestScreenCapturePermission prompts for OS screen capture access when required and returns updated platform info.
func (s *Service) RequestScreenCapturePermission() (PlatformInfo, error) {
	s.mu.RLock()
	perms := s.perms
	s.mu.RUnlock()

	if perms != nil {
		if _, err := perms.RequestScreenCapturePermission(); err != nil {
			return s.GetPlatformInfo(), err
		}
	}
	return s.GetPlatformInfo(), nil
}

// OpenScreenCaptureSettings opens the OS privacy settings pane for screen capture permissions.
func (s *Service) OpenScreenCaptureSettings() error {
	s.mu.RLock()
	perms := s.perms
	s.mu.RUnlock()

	if perms == nil {
		return nil
	}
	return perms.OpenScreenCaptureSettings()
}

func (s *Service) isPlatformSupported() bool {
	s.mu.RLock()
	checker := s.checker
	s.mu.RUnlock()
	if checker == nil {
		return true
	}
	return checker.CheckRequirements().IsSupported
}

// ListWindows returns currently open selectable desktop windows.
func (s *Service) ListWindows() ([]WindowInfo, error) {
	if !s.isPlatformSupported() {
		return nil, ErrPlatformUnsupported
	}
	if s.enumerator == nil {
		return nil, ErrEnumeratorUnavailable
	}
	return s.enumerator.ListWindows()
}

// ListMonitors returns connected desktop displays in virtual screen coordinates.
func (s *Service) ListMonitors() ([]MonitorInfo, error) {
	if s.overlay == nil {
		return []MonitorInfo{}, nil
	}
	return s.overlay.ListMonitors()
}

// GetState returns the current synchronized Picture-in-Picture state.
func (s *Service) GetState() PipState {
	snap := s.currentSnapshot()
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.buildStateLocked(snap)
}

// CreatePin creates a new independent Picture-in-Picture card for windowID and focuses it.
func (s *Service) CreatePin(windowID uint64) (PipState, error) {
	if !s.isPlatformSupported() {
		return s.GetState(), ErrPlatformUnsupported
	}
	if windowID == 0 {
		return s.GetState(), ErrInvalidWindowID
	}
	if s.overlay == nil {
		return s.GetState(), ErrOverlayUnavailable
	}

	matched := s.lookupWindowInfo(windowID)
	settings := s.store.Get()

	snap, err := s.overlay.CreatePin(windowID, settings)
	if err != nil {
		return s.GetState(), err
	}

	s.mu.Lock()
	if snap.FocusedPinID != "" && hasCardByID(snap.Cards, snap.FocusedPinID) {
		s.pinnedWindows[snap.FocusedPinID] = matched
		s.focusedPinID = snap.FocusedPinID
	}
	for _, c := range snap.Cards {
		if c.TargetWindowID == windowID {
			if _, exists := s.pinnedWindows[c.ID]; !exists {
				s.pinnedWindows[c.ID] = matched
			}
		}
	}
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
	return state, nil
}

// DeletePin detaches and removes the Picture-in-Picture card identified by pinID.
func (s *Service) DeletePin(pinID string) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}

	snap, err := s.overlay.DeletePin(pinID)
	if err != nil {
		return s.GetState(), err
	}

	s.mu.Lock()
	delete(s.pinnedWindows, pinID)
	if s.focusedPinID == pinID {
		s.focusedPinID = snap.FocusedPinID
	}
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
	return state, nil
}

// FocusPin sets the active/focused pinned card (or clears selection when pinID is empty).
func (s *Service) FocusPin(pinID string) (PipState, error) {
	snap := s.currentSnapshot()
	if pinID != "" && !hasCardByID(snap.Cards, pinID) {
		return s.GetState(), ErrNoActiveWindow
	}

	if s.overlay != nil {
		updated, err := s.overlay.FocusPin(pinID)
		if err != nil {
			return s.GetState(), err
		}
		snap = updated
	}

	s.mu.Lock()
	s.focusedPinID = pinID
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
	return state, nil
}

// SetHighlightedPin temporarily highlights pinID's native overlay border while pressed in the UI.
func (s *Service) SetHighlightedPin(pinID string) error {
	if s.overlay == nil {
		return nil
	}
	return s.overlay.SetHighlightedPin(pinID)
}

// ClearSelection detaches all pinned cards.
func (s *Service) ClearSelection() (PipState, error) {
	if s.overlay == nil {
		return s.GetState(), nil
	}
	snap, err := s.overlay.DetachAll()
	if err != nil {
		return s.GetState(), err
	}

	s.mu.Lock()
	clear(s.pinnedWindows)
	s.focusedPinID = ""
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
	return state, nil
}

// SetCardVisible shows or hides the Picture-in-Picture card identified by pinID.
func (s *Service) SetCardVisible(pinID string, visible bool) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}
	snap, err := s.overlay.SetCardVisible(pinID, visible)
	if err != nil {
		return s.GetState(), err
	}

	return s.buildAndBroadcast(snap), nil
}

// SetOpacity updates the Picture-in-Picture card transparency (0.15 - 1.0) across all pinned cards.
func (s *Service) SetOpacity(opacity float64) (PipState, error) {
	return s.UpdateSettings(SettingsPatch{Opacity: &opacity})
}

// SetClickThrough enables or disables mouse click pass-through across all Picture-in-Picture cards.
func (s *Service) SetClickThrough(enabled bool) (PipState, error) {
	return s.UpdateSettings(SettingsPatch{ClickThrough: &enabled})
}

// ToggleClickThrough flips click-through mode and returns the updated state.
func (s *Service) ToggleClickThrough() (PipState, error) {
	next := !s.store.Get().ClickThrough
	return s.SetClickThrough(next)
}

// SnapToCorner moves the Picture-in-Picture card identified by pinID to the given corner of its current monitor.
func (s *Service) SnapToCorner(pinID string, corner string) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}
	if !IsPlacementCorner(corner) {
		return s.GetState(), fmt.Errorf("%w %q", ErrUnsupportedCorner, corner)
	}

	settings, err := s.store.ApplyPatch(SettingsPatch{DefaultCorner: &corner})
	if err != nil {
		return s.GetState(), err
	}

	snap, err := s.overlay.SnapToCorner(pinID, corner, settings)
	if err != nil {
		return s.GetState(), err
	}

	s.mu.Lock()
	if hasCardByID(snap.Cards, pinID) {
		s.focusedPinID = pinID
	}
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
	return state, nil
}

// MovePin repositions the Picture-in-Picture card identified by pinID to virtual screen coordinates (x, y).
func (s *Service) MovePin(pinID string, x int, y int, snap bool) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}

	snapState, err := s.overlay.MovePin(pinID, x, y, snap, s.store.Get())
	if err != nil {
		return s.GetState(), err
	}

	return s.buildAndBroadcast(snapState), nil
}

// ResizePin updates the width and height (in virtual screen pixels) of the card identified by pinID.
func (s *Service) ResizePin(pinID string, width int, height int) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}

	snapState, err := s.overlay.ResizePin(pinID, width, height, s.store.Get())
	if err != nil {
		return s.GetState(), err
	}

	return s.buildAndBroadcast(snapState), nil
}

// CapturePreview returns a still snapshot of the target window backing pinID for crop editing.
func (s *Service) CapturePreview(pinID string) (WindowPreview, error) {
	if !s.isPlatformSupported() {
		return WindowPreview{}, ErrPlatformUnsupported
	}
	if s.overlay == nil {
		return WindowPreview{}, ErrOverlayUnavailable
	}
	if pinID == "" {
		return WindowPreview{}, ErrInvalidPinID
	}
	snap := s.currentSnapshot()
	card, ok := findCardByID(snap.Cards, pinID)
	if !ok {
		return WindowPreview{}, ErrNoActiveWindow
	}
	return s.overlay.CapturePreview(card.TargetWindowID, s.store.Get().ExcludeTitlebar)
}

// SetCropRegion applies a normalized crop box to the Picture-in-Picture card identified by pinID.
func (s *Service) SetCropRegion(pinID string, crop CropRegion) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}
	norm := NormalizeCropRegion(crop)
	snap, err := s.overlay.SetCropRegion(pinID, &norm)
	if err != nil {
		return s.GetState(), err
	}

	return s.buildAndBroadcast(snap), nil
}

// ClearCropRegion resets the Picture-in-Picture card identified by pinID back to the full target window.
func (s *Service) ClearCropRegion(pinID string) (PipState, error) {
	if pinID == "" {
		return s.GetState(), ErrInvalidPinID
	}
	if s.overlay == nil {
		return s.GetState(), nil
	}
	snap, err := s.overlay.SetCropRegion(pinID, nil)
	if err != nil {
		return s.GetState(), err
	}

	return s.buildAndBroadcast(snap), nil
}

// UpdateSettings applies a partial settings update, persists it, and syncs all active overlays.
func (s *Service) UpdateSettings(patch SettingsPatch) (PipState, error) {
	s.mu.RLock()
	startupMgr := s.startup
	hotkeyMgr := s.hotkeys
	s.mu.RUnlock()

	if patch.StartAtStartup != nil && startupMgr != nil {
		if err := startupMgr.SetEnabled(*patch.StartAtStartup); err != nil {
			return s.GetState(), err
		}
	}

	if patch.ClickThroughHotkey != nil && hotkeyMgr != nil {
		if err := hotkeyMgr.Sync(*patch.ClickThroughHotkey, func() {
			_, _ = s.ToggleClickThrough()
		}); err != nil {
			return s.GetState(), err
		}
	}

	settings, err := s.store.ApplyPatch(patch)
	if err != nil {
		return s.GetState(), err
	}

	snap := s.currentSnapshot()
	if s.overlay != nil {
		appliedSnap, applyErr := s.overlay.ApplySettings(settings)
		if applyErr != nil {
			return s.GetState(), applyErr
		}
		snap = appliedSnap
	}

	return s.buildAndBroadcast(snap), nil
}

// SetPaddingGuideVisible shows or hides the translucent safe-area padding guide on the active monitor.
func (s *Service) SetPaddingGuideVisible(visible bool) error {
	if s.overlay == nil {
		return nil
	}
	return s.overlay.SetPaddingGuideVisible(visible)
}

func (s *Service) buildAndBroadcast(snap OverlaySnapshot) PipState {
	s.mu.Lock()
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
	return state
}

func (s *Service) handleOverlaySnapshot(snap OverlaySnapshot) {
	s.mu.Lock()
	if snap.FocusedPinID != "" && hasCardByID(snap.Cards, snap.FocusedPinID) {
		s.focusedPinID = snap.FocusedPinID
	}
	s.syncBookkeepingLocked(snap)
	state := s.buildStateLocked(snap)
	s.mu.Unlock()

	s.broadcast(state)
}

func (s *Service) syncBookkeepingLocked(snap OverlaySnapshot) {
	active := make(map[string]struct{}, len(snap.Cards))
	for _, card := range snap.Cards {
		active[card.ID] = struct{}{}
	}
	for id := range s.pinnedWindows {
		if _, exists := active[id]; !exists {
			delete(s.pinnedWindows, id)
		}
	}
	if s.focusedPinID != "" {
		if _, ok := active[s.focusedPinID]; !ok {
			s.focusedPinID = resolveFocusedPinID(snap)
		}
	}
}

func resolveFocusedPinID(snap OverlaySnapshot) string {
	if snap.FocusedPinID != "" && hasCardByID(snap.Cards, snap.FocusedPinID) {
		return snap.FocusedPinID
	}
	if len(snap.Cards) > 0 {
		return snap.Cards[0].ID
	}
	return ""
}

func hasCardByID(cards []CardSnapshot, pinID string) bool {
	_, ok := findCardByID(cards, pinID)
	return ok
}

func findCardByID(cards []CardSnapshot, pinID string) (CardSnapshot, bool) {
	for _, card := range cards {
		if card.ID == pinID {
			return card, true
		}
	}
	return CardSnapshot{}, false
}

func (s *Service) lookupWindowInfo(windowID uint64) WindowInfo {
	fallback := WindowInfo{
		WindowID:    windowID,
		Title:       fmt.Sprintf("Window 0x%X", windowID),
		ProcessName: "Application",
	}
	if s.enumerator == nil {
		return fallback
	}
	windowsList, err := s.enumerator.ListWindows()
	if err != nil {
		return fallback
	}
	for _, w := range windowsList {
		if w.WindowID == windowID {
			return w
		}
	}
	return fallback
}

func (s *Service) currentSnapshot() OverlaySnapshot {
	if s.overlay == nil {
		return OverlaySnapshot{}
	}
	return s.overlay.Snapshot()
}

func (s *Service) buildStateLocked(snap OverlaySnapshot) PipState {
	cards := make([]PinnedCard, 0, len(snap.Cards))
	for _, c := range snap.Cards {
		winInfo, ok := s.pinnedWindows[c.ID]
		if !ok {
			winInfo = WindowInfo{
				WindowID:    c.TargetWindowID,
				Title:       fmt.Sprintf("Window 0x%X", c.TargetWindowID),
				ProcessName: "Application",
			}
		}
		corner := c.ActiveCorner
		if corner == "" {
			corner = CornerNone
		}
		var cropCopy *CropRegion
		if c.CropRegion != nil {
			val := *c.CropRegion
			cropCopy = &val
		}
		cards = append(cards, PinnedCard{
			ID:           c.ID,
			TargetWindow: winInfo,
			CardVisible:  c.CardVisible,
			ActiveCorner: corner,
			CardRect:     c.CardRect,
			MonitorName:  c.MonitorName,
			CropRegion:   cropCopy,
			SourceAspect: c.SourceAspect,
		})
	}

	focused := s.focusedPinID
	if focused != "" && !hasCardByID(snap.Cards, focused) {
		focused = resolveFocusedPinID(snap)
	}

	return PipState{
		PinnedCards:  cards,
		FocusedPinID: focused,
		Settings:     s.store.Get(),
	}
}

func (s *Service) broadcast(state PipState) {
	s.bus.emit(state)
}
