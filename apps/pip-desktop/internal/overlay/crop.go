package overlay

import (
	"math"

	"average.dev/apps/pip-desktop/internal/pip"
)

// ComputeSourceCropRect maps a normalized CropRegion onto source pixel dimensions.
func ComputeSourceCropRect(srcWidth, srcHeight int32, crop *pip.CropRegion) Rect {
	if srcWidth <= 0 || srcHeight <= 0 {
		return Rect{}
	}
	if pip.IsFullCrop(crop) {
		return Rect{Left: 0, Top: 0, Right: srcWidth, Bottom: srcHeight}
	}

	norm := pip.NormalizeCropRegion(*crop)
	left := int32(math.Round(norm.X * float64(srcWidth)))
	top := int32(math.Round(norm.Y * float64(srcHeight)))
	right := int32(math.Round((norm.X + norm.Width) * float64(srcWidth)))
	bottom := int32(math.Round((norm.Y + norm.Height) * float64(srcHeight)))

	if left < 0 {
		left = 0
	}
	if top < 0 {
		top = 0
	}
	if right > srcWidth {
		right = srcWidth
	}
	if bottom > srcHeight {
		bottom = srcHeight
	}
	if right <= left {
		right = min(srcWidth, left+1)
	}
	if bottom <= top {
		bottom = min(srcHeight, top+1)
	}
	return Rect{Left: left, Top: top, Right: right, Bottom: bottom}
}
