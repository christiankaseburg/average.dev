//go:build darwin

package darwin

import (
	"math"

	"average.dev/apps/pip-desktop/internal/overlay"
)

// AppKitRectToTopLeft converts a bottom-left origin AppKit rect into top-left display coordinates.
func AppKitRectToTopLeft(x, y, w, h, primaryScreenHeight float64) overlay.Rect {
	left := int32(math.Round(x))
	top := int32(math.Round(primaryScreenHeight - (y + h)))
	width := int32(math.Round(w))
	height := int32(math.Round(h))
	return overlay.Rect{
		Left:   left,
		Top:    top,
		Right:  left + width,
		Bottom: top + height,
	}
}

// TopLeftRectToAppKit converts top-left display coordinates into a bottom-left origin AppKit frame.
func TopLeftRectToAppKit(r overlay.Rect, primaryScreenHeight float64) (x, y, w, h float64) {
	x = float64(r.Left)
	w = float64(r.Width())
	h = float64(r.Height())
	y = primaryScreenHeight - float64(r.Bottom)
	return x, y, w, h
}
