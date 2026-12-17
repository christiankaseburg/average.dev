package pip_test

import (
	"errors"
	"fmt"
	"path/filepath"
	"testing"

	"average.dev/apps/pip-desktop/internal/config"
	"average.dev/apps/pip-desktop/internal/pip"
)

type stubEnumerator struct {
	windows []pip.WindowInfo
}

type stubStartupManager struct {
	enabled bool
	err     error
	calls   int
}

func (m *stubStartupManager) IsEnabled() (bool, error) {
	return m.enabled, m.err
}

func (m *stubStartupManager) SetEnabled(enabled bool) error {
	m.calls++
	if m.err != nil {
		return m.err
	}
	m.enabled = enabled
	return nil
}

func (e *stubEnumerator) ListWindows() ([]pip.WindowInfo, error) {
	return e.windows, nil
}

type stubOverlay struct {
	seq            uint64
	cards          []pip.CardSnapshot
	monitors       []pip.MonitorInfo
	focusedPinID   string
	highlightedID  string
	lastSettings   pip.PipSettings
	guideVisible   bool
	guideCalls     int
	stateListener  func(pip.OverlaySnapshot)
	hotkeyListener func()
}

func (o *stubOverlay) findIndex(pinID string) int {
	for i, c := range o.cards {
		if c.ID == pinID {
			return i
		}
	}
	return -1
}

func (o *stubOverlay) snapshot() pip.OverlaySnapshot {
	copied := make([]pip.CardSnapshot, len(o.cards))
	for i, c := range o.cards {
		copied[i] = c
		if c.CropRegion != nil {
			cp := *c.CropRegion
			copied[i].CropRegion = &cp
		}
	}
	return pip.OverlaySnapshot{
		Cards:        copied,
		FocusedPinID: o.focusedPinID,
	}
}

func (o *stubOverlay) CreatePin(targetWindowID uint64, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	o.lastSettings = settings
	o.seq++
	id := fmt.Sprintf("pin-%d", o.seq)
	o.cards = append(o.cards, pip.CardSnapshot{
		ID:             id,
		TargetWindowID: targetWindowID,
		CardVisible:    true,
		ActiveCorner:   settings.DefaultCorner,
		CardRect:       pip.OverlayRect{X: 1524, Y: 16, Width: 380, Height: 240},
		MonitorName:    `Display 1`,
		SourceAspect:   16.0 / 9.0,
	})
	o.focusedPinID = id
	return o.snapshot(), nil
}

func (o *stubOverlay) DeletePin(pinID string) (pip.OverlaySnapshot, error) {
	idx := o.findIndex(pinID)
	if idx >= 0 {
		o.cards = append(o.cards[:idx], o.cards[idx+1:]...)
	}
	if o.focusedPinID == pinID {
		if len(o.cards) > 0 {
			o.focusedPinID = o.cards[0].ID
		} else {
			o.focusedPinID = ""
		}
	}
	return o.snapshot(), nil
}

func (o *stubOverlay) DetachAll() (pip.OverlaySnapshot, error) {
	o.cards = nil
	o.focusedPinID = ""
	return o.snapshot(), nil
}

func (o *stubOverlay) FocusPin(pinID string) (pip.OverlaySnapshot, error) {
	o.focusedPinID = pinID
	return o.snapshot(), nil
}

func (o *stubOverlay) SetHighlightedPin(pinID string) error {
	o.highlightedID = pinID
	return nil
}

func (o *stubOverlay) MovePin(pinID string, x int, y int, snap bool, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	o.lastSettings = settings
	if idx := o.findIndex(pinID); idx >= 0 {
		o.cards[idx].CardRect.X = x
		o.cards[idx].CardRect.Y = y
		if snap {
			o.cards[idx].ActiveCorner = pip.CornerNone
		}
	}
	return o.snapshot(), nil
}

func (o *stubOverlay) ResizePin(pinID string, width int, height int, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	o.lastSettings = settings
	if idx := o.findIndex(pinID); idx >= 0 {
		o.cards[idx].CardRect.Width = width
		o.cards[idx].CardRect.Height = height
	}
	return o.snapshot(), nil
}

func (o *stubOverlay) ListMonitors() ([]pip.MonitorInfo, error) {
	return o.monitors, nil
}

func (o *stubOverlay) SetCardVisible(pinID string, visible bool) (pip.OverlaySnapshot, error) {
	if idx := o.findIndex(pinID); idx >= 0 {
		o.cards[idx].CardVisible = visible
	}
	return o.snapshot(), nil
}

func (o *stubOverlay) ApplySettings(settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	o.lastSettings = settings
	return o.snapshot(), nil
}

func (o *stubOverlay) SnapToCorner(pinID string, corner string, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	o.lastSettings = settings
	if idx := o.findIndex(pinID); idx >= 0 {
		o.cards[idx].ActiveCorner = corner
		o.focusedPinID = pinID
	}
	return o.snapshot(), nil
}

func (o *stubOverlay) SetCropRegion(pinID string, crop *pip.CropRegion) (pip.OverlaySnapshot, error) {
	idx := o.findIndex(pinID)
	if idx < 0 {
		return o.snapshot(), nil
	}
	if pip.IsFullCrop(crop) {
		o.cards[idx].CropRegion = nil
	} else {
		cp := *crop
		o.cards[idx].CropRegion = &cp
	}
	return o.snapshot(), nil
}

func (o *stubOverlay) CapturePreview(targetWindowID uint64, _ bool) (pip.WindowPreview, error) {
	return pip.WindowPreview{
		WindowID: targetWindowID,
		ImageURL: "data:image/jpeg;base64,stub",
		Width:    1280,
		Height:   760,
	}, nil
}

func (o *stubOverlay) SetPaddingGuideVisible(visible bool) error {
	o.guideVisible = visible
	o.guideCalls++
	return nil
}

func (o *stubOverlay) Snapshot() pip.OverlaySnapshot {
	return o.snapshot()
}

func (o *stubOverlay) SetStateListener(fn func(pip.OverlaySnapshot)) {
	o.stateListener = fn
}

func (o *stubOverlay) SetHotkeyListener(fn func()) {
	o.hotkeyListener = fn
}

func (o *stubOverlay) Close() error {
	return nil
}

func TestServiceMultiPinSameAndDifferentApps(t *testing.T) {
	t.Parallel()

	store, err := config.NewStore(filepath.Join(t.TempDir(), "settings.json"))
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}

	enum := &stubEnumerator{
		windows: []pip.WindowInfo{
			{WindowID: 1001, Title: "RuneLite - Zezima", ProcessName: "RuneLite.exe", Width: 1280, Height: 760},
			{WindowID: 2002, Title: "Discord - #raid", ProcessName: "Discord.exe", Width: 1120, Height: 720},
		},
	}
	overlay := &stubOverlay{}
	bus := pip.NewStateBus()
	svc := pip.NewService(store, enum, overlay, bus)

	var events []pip.PipState
	bus.Subscribe(func(state pip.PipState) {
		events = append(events, state)
	})

	state, err := svc.CreatePin(1001)
	if err != nil {
		t.Fatalf("CreatePin(1001) #1 failed: %v", err)
	}
	if len(state.PinnedCards) != 1 || state.PinnedCards[0].TargetWindow.Title != "RuneLite - Zezima" {
		t.Fatalf("expected RuneLite pinned card, got %+v", state.PinnedCards)
	}
	firstPinID := state.PinnedCards[0].ID
	if firstPinID == "" || state.FocusedPinID != firstPinID {
		t.Fatalf("expected FocusedPinID=%q, got %q", firstPinID, state.FocusedPinID)
	}

	// Create a second independent pin for the SAME window (e.g. separate crop).
	state, err = svc.CreatePin(1001)
	if err != nil {
		t.Fatalf("CreatePin(1001) #2 failed: %v", err)
	}
	if len(state.PinnedCards) != 2 {
		t.Fatalf("expected 2 independent pins for same window, got %d", len(state.PinnedCards))
	}
	secondPinID := state.PinnedCards[1].ID
	if secondPinID == firstPinID || state.FocusedPinID != secondPinID {
		t.Fatalf("expected distinct pin IDs (%q vs %q) with focus on second", firstPinID, secondPinID)
	}

	// Unselecting via FocusPin("") clears FocusedPinID without deleting pins.
	state, err = svc.FocusPin("")
	if err != nil || state.FocusedPinID != "" || len(state.PinnedCards) != 2 {
		t.Fatalf("expected unselected state with 2 pins remaining, got %+v, err=%v", state, err)
	}
	if svc.GetState().FocusedPinID != "" {
		t.Fatal("expected GetState() to preserve empty FocusedPinID when unselected")
	}

	// MovePin repositions the targeted card (with live snap=false and final snap=true) and ResizePin updates dimensions.
	state, err = svc.MovePin(firstPinID, 120, 240, false)
	if err != nil || state.PinnedCards[0].CardRect.X != 120 || state.PinnedCards[0].CardRect.Y != 240 {
		t.Fatalf("expected live MovePin to move card 1 to (120,240), got %+v, err=%v", state.PinnedCards[0].CardRect, err)
	}
	state, err = svc.MovePin(firstPinID, 130, 250, true)
	if err != nil || state.PinnedCards[0].CardRect.X != 130 || state.PinnedCards[0].CardRect.Y != 250 {
		t.Fatalf("expected final MovePin to move card 1 to (130,250), got %+v, err=%v", state.PinnedCards[0].CardRect, err)
	}
	state, err = svc.ResizePin(firstPinID, 480, 270)
	if err != nil || state.PinnedCards[0].CardRect.Width != 480 || state.PinnedCards[0].CardRect.Height != 270 {
		t.Fatalf("expected ResizePin to update card 1 to 480x270, got %+v, err=%v", state.PinnedCards[0].CardRect, err)
	}

	// SetHighlightedPin and ListMonitors delegate to overlay controller.
	if err := svc.SetHighlightedPin(secondPinID); err != nil || overlay.highlightedID != secondPinID {
		t.Fatalf("expected highlightedID=%q, got %q (err=%v)", secondPinID, overlay.highlightedID, err)
	}
	overlay.monitors = []pip.MonitorInfo{
		{DeviceName: `\\.\DISPLAY1`, Bounds: pip.OverlayRect{X: 0, Y: 0, Width: 1920, Height: 1080}, IsPrimary: true},
	}
	if mons, err := svc.ListMonitors(); err != nil || len(mons) != 1 || !mons[0].IsPrimary {
		t.Fatalf("unexpected ListMonitors result: %+v, err=%v", mons, err)
	}

	// Focus back to firstPinID and snap/crop/hide independently.
	state, err = svc.FocusPin(firstPinID)
	if err != nil || state.FocusedPinID != firstPinID {
		t.Fatalf("FocusPin(%q) failed: state=%+v err=%v", firstPinID, state, err)
	}

	state, err = svc.SnapToCorner(firstPinID, pip.CornerBottomLeft)
	if err != nil {
		t.Fatalf("SnapToCorner failed: %v", err)
	}
	if state.PinnedCards[0].ActiveCorner != pip.CornerBottomLeft || state.PinnedCards[1].ActiveCorner == pip.CornerBottomLeft {
		t.Fatalf("expected only %s snapped to bottom-left, got %+v", firstPinID, state.PinnedCards)
	}

	state, err = svc.SetCardVisible(firstPinID, false)
	if err != nil || state.PinnedCards[0].CardVisible || !state.PinnedCards[1].CardVisible {
		t.Fatalf("expected only %s hidden, got %+v, err=%v", firstPinID, state.PinnedCards, err)
	}

	preview, err := svc.CapturePreview(secondPinID)
	if err != nil || preview.WindowID != 1001 || preview.ImageURL == "" {
		t.Fatalf("unexpected CapturePreview result: %+v, err=%v", preview, err)
	}

	cropped, err := svc.SetCropRegion(firstPinID, pip.CropRegion{X: 0.1, Y: 0.2, Width: 0.5, Height: 0.5})
	if err != nil || cropped.PinnedCards[0].CropRegion == nil || cropped.PinnedCards[1].CropRegion != nil {
		t.Fatalf("expected crop region only on %s, got %+v, err=%v", firstPinID, cropped.PinnedCards, err)
	}

	cleared, err := svc.ClearCropRegion(firstPinID)
	if err != nil || cleared.PinnedCards[0].CropRegion != nil {
		t.Fatalf("expected cleared crop region on %s, got %+v, err=%v", firstPinID, cleared.PinnedCards, err)
	}

	// Global hotkey toggles ClickThrough across settings.
	if overlay.hotkeyListener == nil {
		t.Fatal("expected hotkeyListener to be registered")
	}
	overlay.hotkeyListener()
	if !svc.GetState().Settings.ClickThrough {
		t.Fatal("expected ClickThrough to be enabled after hotkey toggle")
	}

	// Deleting focused pin falls back focus to secondPinID.
	state, err = svc.DeletePin(firstPinID)
	if err != nil || len(state.PinnedCards) != 1 || state.FocusedPinID != secondPinID {
		t.Fatalf("expected only %s remaining and focused, got %+v, err=%v", secondPinID, state, err)
	}

	// External close via overlay state listener removes secondPinID.
	overlay.cards = nil
	overlay.focusedPinID = ""
	overlay.stateListener(pip.OverlaySnapshot{})
	if len(svc.GetState().PinnedCards) != 0 || svc.GetState().FocusedPinID != "" {
		t.Fatalf("expected empty pinned cards after external close, got %+v", svc.GetState())
	}

	if len(events) < 5 {
		t.Fatalf("expected at least 5 state change events, got %d", len(events))
	}
}

func TestServiceSentinelErrors(t *testing.T) {
	t.Parallel()

	store, err := config.NewStore(filepath.Join(t.TempDir(), "settings.json"))
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}

	svc := pip.NewService(store, nil, nil, nil)
	if _, err := svc.ListWindows(); !errors.Is(err, pip.ErrEnumeratorUnavailable) {
		t.Fatalf("expected ErrEnumeratorUnavailable, got %v", err)
	}
	if _, err := svc.CreatePin(0); !errors.Is(err, pip.ErrInvalidWindowID) {
		t.Fatalf("expected ErrInvalidWindowID, got %v", err)
	}
	if _, err := svc.DeletePin(""); !errors.Is(err, pip.ErrInvalidPinID) {
		t.Fatalf("expected ErrInvalidPinID for DeletePin(\"\"), got %v", err)
	}
	if _, err := svc.CreatePin(42); !errors.Is(err, pip.ErrOverlayUnavailable) {
		t.Fatalf("expected ErrOverlayUnavailable, got %v", err)
	}
	if _, err := svc.CapturePreview("pin-1"); !errors.Is(err, pip.ErrOverlayUnavailable) {
		t.Fatalf("expected ErrOverlayUnavailable, got %v", err)
	}

	svcWithOverlay := pip.NewService(store, nil, &stubOverlay{}, nil)
	if _, err := svcWithOverlay.CapturePreview("pin-1"); !errors.Is(err, pip.ErrNoActiveWindow) {
		t.Fatalf("expected ErrNoActiveWindow, got %v", err)
	}
	if _, err := svcWithOverlay.FocusPin("pin-1"); !errors.Is(err, pip.ErrNoActiveWindow) {
		t.Fatalf("expected ErrNoActiveWindow for FocusPin, got %v", err)
	}
	if _, err := svcWithOverlay.SnapToCorner("pin-1", "center"); !errors.Is(err, pip.ErrUnsupportedCorner) {
		t.Fatalf("expected ErrUnsupportedCorner, got %v", err)
	}

	if err := svc.SetPaddingGuideVisible(true); err != nil {
		t.Fatalf("expected nil-overlay SetPaddingGuideVisible to succeed, got %v", err)
	}
}

func TestServiceStartupManagerSyncAndUpdates(t *testing.T) {
	t.Parallel()

	store, err := config.NewStore(filepath.Join(t.TempDir(), "settings.json"))
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}

	svc := pip.NewService(store, nil, &stubOverlay{}, nil)
	mgr := &stubStartupManager{enabled: true}
	pip.ConfigureStartup(svc, mgr)

	if !svc.GetState().Settings.StartAtStartup {
		t.Fatal("expected ConfigureStartup to sync initial OS startup enabled=true into settings")
	}

	disable := false
	state, err := svc.UpdateSettings(pip.SettingsPatch{StartAtStartup: &disable})
	if err != nil {
		t.Fatalf("UpdateSettings(StartAtStartup=false) failed: %v", err)
	}
	if state.Settings.StartAtStartup || mgr.enabled || mgr.calls != 1 {
		t.Fatalf("expected startup disabled cleanly, got state=%v mgr=%+v", state.Settings.StartAtStartup, mgr)
	}

	// Error from startup manager must abort UpdateSettings without mutating stored setting.
	mgr.err = errors.New("startup registration denied")
	enable := true
	if _, err := svc.UpdateSettings(pip.SettingsPatch{StartAtStartup: &enable}); err == nil {
		t.Fatal("expected error when StartupManager.SetEnabled fails")
	}
	if svc.GetState().Settings.StartAtStartup {
		t.Fatal("expected StartAtStartup to remain false after SetEnabled error")
	}
}

type stubChecker struct {
	info pip.PlatformInfo
}

func (c *stubChecker) CheckRequirements() pip.PlatformInfo {
	return c.info
}

type stubPerms struct {
	granted      bool
	requestErr   error
	openedCalled bool
}

func (p *stubPerms) HasScreenCapturePermission() bool {
	return p.granted
}

func (p *stubPerms) RequestScreenCapturePermission() (bool, error) {
	if p.requestErr != nil {
		return false, p.requestErr
	}
	p.granted = true
	return true, nil
}

func (p *stubPerms) OpenScreenCaptureSettings() error {
	p.openedCalled = true
	return nil
}

type stubHotkeys struct {
	lastSpec string
	syncErr  error
	trigger  func()
}

func (h *stubHotkeys) Sync(spec string, onTrigger func()) error {
	if h.syncErr != nil {
		return h.syncErr
	}
	h.lastSpec = spec
	h.trigger = onTrigger
	return nil
}

func (h *stubHotkeys) Close() error {
	return nil
}

func TestServicePlatformRequirementsPermissionsAndHotkeys(t *testing.T) {
	t.Parallel()

	store, err := config.NewStore(filepath.Join(t.TempDir(), "settings.json"))
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}

	svc := pip.NewService(store, &stubEnumerator{}, &stubOverlay{}, nil)
	hotkeys := &stubHotkeys{}
	pip.ConfigureHotkeys(svc, hotkeys)
	if hotkeys.lastSpec != "Alt+Shift+T" || hotkeys.trigger == nil {
		t.Fatalf("expected initial hotkey sync, got spec=%q", hotkeys.lastSpec)
	}
	hotkeys.trigger()
	if !svc.GetState().Settings.ClickThrough {
		t.Fatal("expected hotkey trigger callback to toggle ClickThrough")
	}

	nextHotkey := "Ctrl+Shift+L"
	if _, err := svc.UpdateSettings(pip.SettingsPatch{ClickThroughHotkey: &nextHotkey}); err != nil {
		t.Fatalf("UpdateSettings hotkey failed: %v", err)
	}
	if hotkeys.lastSpec != nextHotkey {
		t.Fatalf("expected synced hotkey %q, got %q", nextHotkey, hotkeys.lastSpec)
	}

	perms := &stubPerms{granted: false}
	checker := &stubChecker{
		info: pip.PlatformInfo{
			OS:                           "darwin",
			OSVersion:                    "14.6.1",
			IsSupported:                  true,
			RequiresScreenCaptureConsent: true,
		},
	}
	pip.ConfigurePlatform(svc, checker, perms)

	info := svc.GetPlatformInfo()
	if !info.IsSupported || info.HasScreenCaptureConsent {
		t.Fatalf("expected supported platform without consent yet, got %+v", info)
	}

	updatedInfo, err := svc.RequestScreenCapturePermission()
	if err != nil || !updatedInfo.HasScreenCaptureConsent {
		t.Fatalf("expected consent granted after request, got info=%+v err=%v", updatedInfo, err)
	}

	if err := svc.OpenScreenCaptureSettings(); err != nil || !perms.openedCalled {
		t.Fatalf("expected OpenScreenCaptureSettings to delegate, opened=%v err=%v", perms.openedCalled, err)
	}

	checker.info.IsSupported = false
	if _, err := svc.ListWindows(); !errors.Is(err, pip.ErrPlatformUnsupported) {
		t.Fatalf("expected ErrPlatformUnsupported from ListWindows, got %v", err)
	}
	if _, err := svc.CreatePin(1001); !errors.Is(err, pip.ErrPlatformUnsupported) {
		t.Fatalf("expected ErrPlatformUnsupported from CreatePin, got %v", err)
	}
}
