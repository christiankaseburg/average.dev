package overlay

import "average.dev/apps/pip-desktop/internal/pip"

// HitRegion identifies how pointer coordinates interact with a floating overlay card.
type HitRegion uint8

const (
	HitTransparent HitRegion = iota
	HitMove
	HitLeft
	HitRight
	HitTop
	HitTopLeft
	HitTopRight
	HitBottom
	HitBottomLeft
	HitBottomRight
)

// ResizeEdge identifies which border or corner of an overlay card is being dragged to resize.
type ResizeEdge uint8

const (
	EdgeLeft ResizeEdge = iota + 1
	EdgeRight
	EdgeTop
	EdgeTopLeft
	EdgeTopRight
	EdgeBottom
	EdgeBottomLeft
	EdgeBottomRight
)

// Rect represents virtual-screen coordinates using a top-left origin.
type Rect struct {
	Left   int32
	Top    int32
	Right  int32
	Bottom int32
}

// Width returns the rectangle width in pixels/points.
func (r Rect) Width() int32 {
	return r.Right - r.Left
}

// Height returns the rectangle height in pixels/points.
func (r Rect) Height() int32 {
	return r.Bottom - r.Top
}

// ToOverlayRect converts a Rect into the public pip.OverlayRect DTO.
func (r Rect) ToOverlayRect() pip.OverlayRect {
	return pip.OverlayRect{
		X:      int(r.Left),
		Y:      int(r.Top),
		Width:  int(r.Width()),
		Height: int(r.Height()),
	}
}

// HitTestBorder maps screen coordinates (x, y) within rect to a border/corner HitRegion or HitMove.
func HitTestBorder(x, y int32, rect Rect, border int32) HitRegion {
	onLeft := x < rect.Left+border
	onRight := x >= rect.Right-border
	onTop := y < rect.Top+border
	onBottom := y >= rect.Bottom-border

	switch {
	case onTop && onLeft:
		return HitTopLeft
	case onTop && onRight:
		return HitTopRight
	case onBottom && onLeft:
		return HitBottomLeft
	case onBottom && onRight:
		return HitBottomRight
	case onLeft:
		return HitLeft
	case onRight:
		return HitRight
	case onTop:
		return HitTop
	case onBottom:
		return HitBottom
	default:
		return HitMove
	}
}
