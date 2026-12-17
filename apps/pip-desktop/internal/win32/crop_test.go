package win32

import (
	"testing"

	"average.dev/apps/pip-desktop/internal/pip"
)

func TestComputeSourceCropRect(t *testing.T) {
	t.Parallel()

	full := ComputeSourceCropRect(1920, 1080, nil)
	if full != (Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}) {
		t.Fatalf("expected full rect for nil crop, got %+v", full)
	}

	// Nearly full frame should also normalize to full rect
	nearFull := ComputeSourceCropRect(1920, 1080, &pip.CropRegion{X: 0.001, Y: 0.001, Width: 0.998, Height: 0.998})
	if nearFull != (Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}) {
		t.Fatalf("expected full rect for near-full crop, got %+v", nearFull)
	}

	// Sub-region crop (e.g. YouTube video box inside browser)
	yt := ComputeSourceCropRect(1600, 1000, &pip.CropRegion{X: 0.05, Y: 0.12, Width: 0.65, Height: 0.55})
	want := Rect{Left: 80, Top: 120, Right: 1120, Bottom: 670}
	if yt != want {
		t.Fatalf("expected %+v, got %+v", want, yt)
	}

	// Out-of-range inputs should clamp safely inside bounds
	clamped := ComputeSourceCropRect(1000, 800, &pip.CropRegion{X: -0.2, Y: 0.9, Width: 0.8, Height: 0.5})
	if clamped.Left != 0 || clamped.Top != 720 || clamped.Right > 1000 || clamped.Bottom > 800 {
		t.Fatalf("unexpected clamped rect: %+v", clamped)
	}
}
