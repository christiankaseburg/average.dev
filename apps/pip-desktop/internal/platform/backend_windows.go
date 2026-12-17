//go:build windows

package platform

import (
	"average.dev/apps/pip-desktop/internal/pip"
	"average.dev/apps/pip-desktop/internal/platform/win32"
)

type windowsRequirementChecker struct{}

func (windowsRequirementChecker) CheckRequirements() pip.PlatformInfo {
	major, minor, build := win32.QueryOSVersion()
	return EvaluateWindowsRequirements(major, minor, build)
}

type noopPermissionManager struct{}

func (noopPermissionManager) HasScreenCapturePermission() bool           { return true }
func (noopPermissionManager) RequestScreenCapturePermission() (bool, error) { return true, nil }
func (noopPermissionManager) OpenScreenCaptureSettings() error           { return nil }

// NewBackend returns the Windows platform backend.
func NewBackend() Backend {
	return Backend{
		InitProcess:  win32.SetProcessDPIAwareV2,
		Requirements: windowsRequirementChecker{},
		Permissions:  noopPermissionManager{},
		NewOverlay: func(settings pip.PipSettings) (pip.OverlayController, error) {
			return win32.NewOverlayManager(settings)
		},
		NewEnumerator: func() pip.WindowEnumerator {
			return win32.NewDesktopEnumerator()
		},
	}
}
