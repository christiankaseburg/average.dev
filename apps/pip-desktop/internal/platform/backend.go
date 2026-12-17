package platform

import "average.dev/apps/pip-desktop/internal/pip"

// Backend bundles OS-specific process initialization, requirement checks, permissions, and factories.
type Backend struct {
	InitProcess   func()
	Requirements  pip.RequirementChecker
	Permissions   pip.PermissionManager
	NewOverlay    func(pip.PipSettings) (pip.OverlayController, error)
	NewEnumerator func() pip.WindowEnumerator
}
