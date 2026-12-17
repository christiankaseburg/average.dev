//go:build !windows

package win32

import (
	"fmt"

	"average.dev/apps/pip-desktop/internal/pip"
)

// DesktopEnumerator enumerates desktop windows on Windows hosts.
type DesktopEnumerator struct{}

// NewDesktopEnumerator creates a DesktopEnumerator instance.
func NewDesktopEnumerator() *DesktopEnumerator {
	return &DesktopEnumerator{}
}

// ListWindows returns an error on non-Windows platforms.
func (e *DesktopEnumerator) ListWindows() ([]pip.WindowInfo, error) {
	return nil, fmt.Errorf("window enumeration requires Windows")
}
