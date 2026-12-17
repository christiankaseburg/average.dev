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

// RequirementChecker evaluates whether the host OS satisfies minimum runtime requirements.
type RequirementChecker interface {
	CheckRequirements() PlatformInfo
}

// PermissionManager checks and requests OS privacy permissions (such as screen capture consent).
type PermissionManager interface {
	HasScreenCapturePermission() bool
	RequestScreenCapturePermission() (bool, error)
	OpenScreenCaptureSettings() error
}

// HotkeyManager registers and updates the global click-through shortcut.
type HotkeyManager interface {
	Sync(accelerator string, onTrigger func()) error
	Close() error
}

// OverlayController manages native floating Picture-in-Picture overlay cards.
type OverlayController interface {
	CreatePin(targetWindowID uint64, settings PipSettings) (OverlaySnapshot, error)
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
	CapturePreview(targetWindowID uint64, excludeTitlebar bool) (WindowPreview, error)
	ListMonitors() ([]MonitorInfo, error)
	SetPaddingGuideVisible(visible bool) error
	Snapshot() OverlaySnapshot
	SetStateListener(fn func(OverlaySnapshot))
	SetHotkeyListener(fn func())
	Close() error
}
