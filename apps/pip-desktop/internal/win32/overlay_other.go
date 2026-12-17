//go:build !windows

package win32

import (
	"fmt"

	"average.dev/apps/pip-desktop/internal/pip"
)

// SetProcessDPIAwareV2 is a no-op on non-Windows platforms.
func SetProcessDPIAwareV2() {}

// OverlayManager stubs the Windows overlay manager on non-Windows platforms.
type OverlayManager struct{}

// NewOverlayManager returns an unsupported error on non-Windows platforms.
func NewOverlayManager(_ pip.PipSettings) (*OverlayManager, error) {
	return nil, fmt.Errorf("Picture-in-Picture overlay requires Windows")
}

func (m *OverlayManager) CreatePin(_ uint64, _ pip.PipSettings) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, fmt.Errorf("Picture-in-Picture overlay requires Windows")
}

func (m *OverlayManager) DeletePin(_ string) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) FocusPin(_ string) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) SetHighlightedPin(_ string) error {
	return nil
}

func (m *OverlayManager) DetachAll() (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) SetCardVisible(_ string, _ bool) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) ApplySettings(_ pip.PipSettings) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) SnapToCorner(_ string, _ string, _ pip.PipSettings) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) MovePin(_ string, _ int, _ int, _ bool, _ pip.PipSettings) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) ResizePin(_ string, _ int, _ int, _ pip.PipSettings) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) SetCropRegion(_ string, _ *pip.CropRegion) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}

func (m *OverlayManager) CapturePreview(_ uint64, _ bool) (pip.WindowPreview, error) {
	return pip.WindowPreview{}, fmt.Errorf("Picture-in-Picture overlay requires Windows")
}

func (m *OverlayManager) ListMonitors() ([]pip.MonitorInfo, error) {
	return []pip.MonitorInfo{}, nil
}

func (m *OverlayManager) SetPaddingGuideVisible(_ bool) error {
	return nil
}

func (m *OverlayManager) Snapshot() pip.OverlaySnapshot {
	return pip.OverlaySnapshot{}
}

func (m *OverlayManager) SetStateListener(_ func(pip.OverlaySnapshot)) {}
func (m *OverlayManager) SetHotkeyListener(_ func())                   {}
func (m *OverlayManager) Close() error                                 { return nil }
