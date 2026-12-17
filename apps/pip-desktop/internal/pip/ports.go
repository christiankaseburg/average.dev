package pip

// SettingsStore defines persistent configuration storage used by Service.
type SettingsStore interface {
	Get() PipSettings
	ApplyPatch(patch SettingsPatch) (PipSettings, error)
}

// StartupManager configures OS login auto-start registration for the desktop app.
type StartupManager interface {
	IsEnabled() (bool, error)
	SetEnabled(enabled bool) error
}

// WindowEnumerator discovers selectable top-level desktop windows.
type WindowEnumerator interface {
	ListWindows() ([]WindowInfo, error)
}

// OverlayController manages the native Win32/DWM floating Picture-in-Picture cards.
type OverlayController interface {
	CreatePin(targetHWND uint64, settings PipSettings) (OverlaySnapshot, error)
	DeletePin(pinID string) (OverlaySnapshot, error)
	FocusPin(pinID string) (OverlaySnapshot, error)
	SetHighlightedPin(pinID string) error
	DetachAll() (OverlaySnapshot, error)
	SetCardVisible(pinID string, visible bool) (OverlaySnapshot, error)
	ApplySettings(settings PipSettings) (OverlaySnapshot, error)
	SnapToCorner(pinID string, corner string, settings PipSettings) (OverlaySnapshot, error)
	MovePin(pinID string, x int, y int, snap bool, settings PipSettings) (OverlaySnapshot, error)
	ResizePin(pinID string, width int, height int, settings PipSettings) (OverlaySnapshot, error)
	SetCropRegion(pinID string, crop *CropRegion) (OverlaySnapshot, error)
	CapturePreview(targetHWND uint64, clientAreaOnly bool) (WindowPreview, error)
	ListMonitors() ([]MonitorInfo, error)
	SetPaddingGuideVisible(visible bool) error
	Snapshot() OverlaySnapshot
	SetStateListener(fn func(OverlaySnapshot))
	SetHotkeyListener(fn func())
	Close() error
}
