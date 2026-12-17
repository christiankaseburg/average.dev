package pip

import "testing"

func TestIsPlacementCorner(t *testing.T) {
	t.Parallel()

	for _, corner := range []string{CornerTopLeft, CornerTopRight, CornerBottomLeft, CornerBottomRight} {
		if !IsPlacementCorner(corner) {
			t.Fatalf("expected %q to be a valid placement corner", corner)
		}
	}
	for _, invalid := range []string{"", CornerNone, "center"} {
		if IsPlacementCorner(invalid) {
			t.Fatalf("expected %q not to be a valid placement corner", invalid)
		}
	}
}

func TestNormalizeAndIsFullCrop(t *testing.T) {
	t.Parallel()

	if !IsFullCrop(nil) {
		t.Fatal("expected nil crop to count as full crop")
	}
	if !IsFullCrop(&CropRegion{X: 0.002, Y: 0.002, Width: 0.997, Height: 0.997}) {
		t.Fatal("expected near-full crop to count as full crop")
	}

	clamped := NormalizeCropRegion(CropRegion{X: -0.5, Y: 0.98, Width: 2.0, Height: 0.01})
	if clamped.X != 0 || clamped.Y != maxCropOrigin || clamped.Width != 1.0 || clamped.Height != minCropExtent {
		t.Fatalf("unexpected clamped crop: %+v", clamped)
	}
}
