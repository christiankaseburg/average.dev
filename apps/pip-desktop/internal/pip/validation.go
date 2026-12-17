package pip

const (
	minCropExtent   = 0.05
	fullCropEpsilon = 0.995
	maxCropOrigin   = 1.0 - minCropExtent
)

// IsPlacementCorner reports whether corner is one of the four valid screen corners.
func IsPlacementCorner(corner string) bool {
	switch corner {
	case CornerTopLeft, CornerTopRight, CornerBottomLeft, CornerBottomRight:
		return true
	default:
		return false
	}
}

// NormalizeCropRegion clamps a CropRegion within [0..1] bounds with a 5% minimum extent.
func NormalizeCropRegion(c CropRegion) CropRegion {
	x := min(max(c.X, 0), maxCropOrigin)
	y := min(max(c.Y, 0), maxCropOrigin)
	w := min(max(c.Width, minCropExtent), 1.0-x)
	h := min(max(c.Height, minCropExtent), 1.0-y)
	return CropRegion{X: x, Y: y, Width: w, Height: h}
}

// IsFullCrop returns true when c is nil or covers effectively the entire source frame.
func IsFullCrop(c *CropRegion) bool {
	if c == nil {
		return true
	}
	norm := NormalizeCropRegion(*c)
	return norm.X <= 0.005 && norm.Y <= 0.005 && norm.Width >= fullCropEpsilon && norm.Height >= fullCropEpsilon
}
