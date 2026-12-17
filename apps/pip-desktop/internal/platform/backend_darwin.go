//go:build darwin

package platform

import (
	"average.dev/apps/pip-desktop/internal/pip"
	"average.dev/apps/pip-desktop/internal/platform/darwin"
)

type darwinRequirementChecker struct {
	perms *darwin.PermissionManager
}

func (c darwinRequirementChecker) CheckRequirements() pip.PlatformInfo {
	major, minor, patch := darwin.QueryOSVersion()
	return EvaluateDarwinRequirements(major, minor, patch, c.perms.HasScreenCapturePermission())
}

// NewBackend returns the macOS platform backend.
func NewBackend() Backend {
	perms := darwin.NewPermissionManager()
	return Backend{
		InitProcess:  func() {},
		Requirements: darwinRequirementChecker{perms: perms},
		Permissions:  perms,
		NewOverlay: func(settings pip.PipSettings) (pip.OverlayController, error) {
			return darwin.NewOverlayManager(settings)
		},
		NewEnumerator: func() pip.WindowEnumerator {
			return darwin.NewWindowEnumerator()
		},
	}
}
