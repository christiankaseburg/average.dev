//go:build windows

package win32

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"golang.org/x/sys/windows/registry"
)

const runRegistryPath = `Software\Microsoft\Windows\CurrentVersion\Run`

// RegistryStartupManager toggles auto-start registration for the current Windows user.
type RegistryStartupManager struct {
	appName string
	exePath string
}

// NewRegistryStartupManager resolves the running executable path and constructs a RegistryStartupManager.
func NewRegistryStartupManager(appName string) *RegistryStartupManager {
	exePath, err := os.Executable()
	if err == nil {
		if resolved, symErr := filepath.EvalSymlinks(exePath); symErr == nil {
			exePath = resolved
		}
	}
	return &RegistryStartupManager{
		appName: appName,
		exePath: exePath,
	}
}

// FormatStartupCommand quotes an executable path for Windows Run registry entries.
func FormatStartupCommand(exePath string) string {
	return fmt.Sprintf(`"%s"`, exePath)
}

// IsEnabled reports whether appName has a non-empty startup value in HKCU\...\Run.
func (m *RegistryStartupManager) IsEnabled() (bool, error) {
	key, err := registry.OpenKey(registry.CURRENT_USER, runRegistryPath, registry.QUERY_VALUE)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("open startup registry key: %w", err)
	}
	defer func() {
		_ = key.Close()
	}()

	val, _, err := key.GetStringValue(m.appName)
	if err != nil {
		if errors.Is(err, registry.ErrNotExist) {
			return false, nil
		}
		return false, fmt.Errorf("read startup registry value: %w", err)
	}
	return val != "", nil
}

// SetEnabled writes or deletes the HKCU\...\Run entry for appName.
func (m *RegistryStartupManager) SetEnabled(enabled bool) error {
	if m.exePath == "" && enabled {
		return errors.New("executable path unavailable for startup registration")
	}

	if !enabled {
		key, err := registry.OpenKey(registry.CURRENT_USER, runRegistryPath, registry.SET_VALUE)
		if err != nil {
			if errors.Is(err, registry.ErrNotExist) {
				return nil
			}
			return fmt.Errorf("open startup registry key: %w", err)
		}
		defer func() {
			_ = key.Close()
		}()

		if err := key.DeleteValue(m.appName); err != nil && !errors.Is(err, registry.ErrNotExist) {
			return fmt.Errorf("remove startup registry value: %w", err)
		}
		return nil
	}

	key, _, err := registry.CreateKey(registry.CURRENT_USER, runRegistryPath, registry.SET_VALUE)
	if err != nil {
		return fmt.Errorf("open startup registry key for write: %w", err)
	}
	defer func() {
		_ = key.Close()
	}()

	if err := key.SetStringValue(m.appName, FormatStartupCommand(m.exePath)); err != nil {
		return fmt.Errorf("write startup registry value: %w", err)
	}
	return nil
}
