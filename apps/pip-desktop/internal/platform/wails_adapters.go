package platform

import (
	"sync"

	"average.dev/apps/pip-desktop/internal/overlay"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type autostartAPI interface {
	IsEnabled() (bool, error)
	Enable() error
	Disable() error
}

type globalShortcutAPI interface {
	Register(accelerator string, callback func()) error
	Unregister(accelerator string) error
}

// WailsStartupManager adapts Wails v3 AutostartManager to pip.StartupManager across Windows and macOS.
type WailsStartupManager struct {
	autostart autostartAPI
}

// NewWailsStartupManager constructs a cross-platform StartupManager backed by app.Autostart.
func NewWailsStartupManager(app *application.App) *WailsStartupManager {
	if app == nil || app.Autostart == nil {
		return &WailsStartupManager{}
	}
	return &WailsStartupManager{autostart: app.Autostart}
}

// IsEnabled reports whether login auto-start is currently enabled for the app.
func (m *WailsStartupManager) IsEnabled() (bool, error) {
	if m.autostart == nil {
		return false, nil
	}
	return m.autostart.IsEnabled()
}

// SetEnabled enables or disables login auto-start registration.
func (m *WailsStartupManager) SetEnabled(enabled bool) error {
	if m.autostart == nil {
		return nil
	}
	if enabled {
		return m.autostart.Enable()
	}
	return m.autostart.Disable()
}

// WailsHotkeyManager adapts Wails v3 GlobalShortcutManager to pip.HotkeyManager.
type WailsHotkeyManager struct {
	mu          sync.Mutex
	shortcuts   globalShortcutAPI
	activeAccel string
}

// NewWailsHotkeyManager constructs a cross-platform HotkeyManager backed by app.GlobalShortcut.
func NewWailsHotkeyManager(app *application.App) *WailsHotkeyManager {
	if app == nil || app.GlobalShortcut == nil {
		return &WailsHotkeyManager{}
	}
	return &WailsHotkeyManager{shortcuts: app.GlobalShortcut}
}

// Sync parses spec and registers it globally, unregistering any prior shortcut.
func (m *WailsHotkeyManager) Sync(spec string, onTrigger func()) error {
	chord, err := overlay.ParseHotkey(spec)
	if err != nil {
		return err
	}
	accel := chord.WailsAccelerator()

	m.mu.Lock()
	defer m.mu.Unlock()

	if m.shortcuts == nil {
		m.activeAccel = accel
		return nil
	}
	if m.activeAccel == accel {
		return nil
	}
	if m.activeAccel != "" {
		_ = m.shortcuts.Unregister(m.activeAccel)
		m.activeAccel = ""
	}
	if err := m.shortcuts.Register(accel, onTrigger); err != nil {
		return err
	}
	m.activeAccel = accel
	return nil
}

// Close unregisters any active global shortcut.
func (m *WailsHotkeyManager) Close() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.shortcuts != nil && m.activeAccel != "" {
		err := m.shortcuts.Unregister(m.activeAccel)
		m.activeAccel = ""
		return err
	}
	m.activeAccel = ""
	return nil
}
