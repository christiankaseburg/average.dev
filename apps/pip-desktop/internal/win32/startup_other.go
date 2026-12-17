//go:build !windows

package win32

import "fmt"

// RegistryStartupManager is a no-op stub on non-Windows hosts.
type RegistryStartupManager struct{}

// NewRegistryStartupManager constructs a no-op RegistryStartupManager outside Windows.
func NewRegistryStartupManager(_ string) *RegistryStartupManager {
	return &RegistryStartupManager{}
}

// FormatStartupCommand quotes an executable path consistently across platforms.
func FormatStartupCommand(exePath string) string {
	return fmt.Sprintf(`"%s"`, exePath)
}

// IsEnabled returns false on non-Windows hosts.
func (m *RegistryStartupManager) IsEnabled() (bool, error) {
	return false, nil
}

// SetEnabled is a no-op on non-Windows hosts.
func (m *RegistryStartupManager) SetEnabled(_ bool) error {
	return nil
}
