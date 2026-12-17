//go:build !windows

package win32

import (
	"fmt"

	"average.dev/apps/pip-desktop/internal/pip"
)

// CapturePreview returns an unsupported error on non-Windows platforms.
func (m *OverlayManager) CapturePreview(_ uint64, _ bool) (pip.WindowPreview, error) {
	return pip.WindowPreview{}, fmt.Errorf("window preview capture requires Windows")
}

// SetCropRegion stubs crop region updates on non-Windows platforms.
func (m *OverlayManager) SetCropRegion(_ *pip.CropRegion) (pip.OverlaySnapshot, error) {
	return pip.OverlaySnapshot{}, nil
}
