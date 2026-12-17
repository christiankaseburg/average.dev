//go:build !windows && !darwin

package platform

import (
	"runtime"

	"average.dev/apps/pip-desktop/internal/pip"
)

type unsupportedRequirementChecker struct{}

func (unsupportedRequirementChecker) CheckRequirements() pip.PlatformInfo {
	return EvaluateUnsupportedPlatform(runtime.GOOS)
}

type unsupportedPermissionManager struct{}

func (unsupportedPermissionManager) HasScreenCapturePermission() bool           { return false }
func (unsupportedPermissionManager) RequestScreenCapturePermission() (bool, error) { return false, pip.ErrPlatformUnsupported }
func (unsupportedPermissionManager) OpenScreenCaptureSettings() error           { return pip.ErrPlatformUnsupported }

// NewBackend returns a safe fallback backend on unsupported operating systems.
func NewBackend() Backend {
	return Backend{
		InitProcess:  func() {},
		Requirements: unsupportedRequirementChecker{},
		Permissions:  unsupportedPermissionManager{},
	}
}
