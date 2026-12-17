package win32

import "average.dev/apps/pip-desktop/internal/pip"

// Win32 WM_NCHITTEST return codes for borderless resizing and dragging.
const (
	HTTransparent uintptr = ^uintptr(0)
	HTCaption     uintptr = 2
	HTLeft        uintptr = 10
	HTRight       uintptr = 11
	HTTop         uintptr = 12
	HTTopLeft     uintptr = 13
	HTTopRight    uintptr = 14
	HTBottom      uintptr = 15
	HTBottomLeft  uintptr = 16
	HTBottomRight uintptr = 17
)

// Rect mirrors Win32 RECT in int32 virtual-screen coordinates.
type Rect struct {
	Left   int32
	Top    int32
	Right  int32
	Bottom int32
}

// Width returns the rectangle width in pixels.
func (r Rect) Width() int32 {
	return r.Right - r.Left
}

// Height returns the rectangle height in pixels.
func (r Rect) Height() int32 {
	return r.Bottom - r.Top
}

// ToOverlayRect converts a Win32 Rect into the public OverlayRect DTO.
func (r Rect) ToOverlayRect() pip.OverlayRect {
	return pip.OverlayRect{
		X:      int(r.Left),
		Y:      int(r.Top),
		Width:  int(r.Width()),
		Height: int(r.Height()),
	}
}

// HitTestBorder maps screen cursor coordinates (x, y) within rect to a Win32 hit-test code.
func HitTestBorder(x, y int32, rect Rect, border int32) uintptr {
	onLeft := x < rect.Left+border
	onRight := x >= rect.Right-border
	onTop := y < rect.Top+border
	onBottom := y >= rect.Bottom-border

	switch {
	case onTop && onLeft:
		return HTTopLeft
	case onTop && onRight:
		return HTTopRight
	case onBottom && onLeft:
		return HTBottomLeft
	case onBottom && onRight:
		return HTBottomRight
	case onLeft:
		return HTLeft
	case onRight:
		return HTRight
	case onTop:
		return HTTop
	case onBottom:
		return HTBottom
	default:
		return HTCaption
	}
}
