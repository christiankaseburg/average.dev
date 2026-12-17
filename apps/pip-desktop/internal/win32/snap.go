package win32

import (
	"math"

	"average.dev/apps/pip-desktop/internal/pip"
)

// Win32 WM_SIZING edge constants.
const (
	EdgeLeft        uintptr = 1
	EdgeRight       uintptr = 2
	EdgeTop         uintptr = 3
	EdgeTopLeft     uintptr = 4
	EdgeTopRight    uintptr = 5
	EdgeBottom      uintptr = 6
	EdgeBottomLeft  uintptr = 7
	EdgeBottomRight uintptr = 8
)

// PaddedWorkArea returns workArea inset uniformly on all four sides by margin, clamped so bounds never invert.
func PaddedWorkArea(workArea Rect, margin int32) Rect {
	if margin < 0 {
		margin = 0
	}

	left := workArea.Left + margin
	top := workArea.Top + margin
	right := workArea.Right - margin
	bottom := workArea.Bottom - margin

	if left > right {
		midX := (workArea.Left + workArea.Right) / 2
		left = midX
		right = midX
	}
	if top > bottom {
		midY := (workArea.Top + workArea.Bottom) / 2
		top = midY
		bottom = midY
	}

	return Rect{
		Left:   left,
		Top:    top,
		Right:  right,
		Bottom: bottom,
	}
}

// ClampToPaddedWorkArea shifts window so it stays completely inside PaddedWorkArea(workArea, margin) without resizing.
func ClampToPaddedWorkArea(window Rect, workArea Rect, margin int32) (Rect, bool) {
	safe := PaddedWorkArea(workArea, margin)
	w := window.Width()
	h := window.Height()
	left := clampAxisPos(window.Left, w, safe.Left, safe.Right)
	top := clampAxisPos(window.Top, h, safe.Top, safe.Bottom)
	clamped := Rect{
		Left:   left,
		Top:    top,
		Right:  left + w,
		Bottom: top + h,
	}
	return clamped, clamped != window
}

func clampAxisPos(pos, size, boundMin, boundMax int32) int32 {
	if size >= boundMax-boundMin || pos < boundMin {
		return boundMin
	}
	if pos+size > boundMax {
		return boundMax - size
	}
	return pos
}

// CornerRect places a window of (width, height) into the given monitor workArea corner inset by margin.
func CornerRect(width, height int32, workArea Rect, corner string, margin int32) Rect {
	if width < 1 {
		width = 1
	}
	if height < 1 {
		height = 1
	}

	safe := PaddedWorkArea(workArea, margin)
	left := safe.Right - width
	top := safe.Top

	switch corner {
	case pip.CornerTopLeft:
		left = safe.Left
		top = safe.Top
	case pip.CornerTopRight:
		left = safe.Right - width
		top = safe.Top
	case pip.CornerBottomLeft:
		left = safe.Left
		top = safe.Bottom - height
	case pip.CornerBottomRight:
		left = safe.Right - width
		top = safe.Bottom - height
	}

	return Rect{
		Left:   left,
		Top:    top,
		Right:  left + width,
		Bottom: top + height,
	}
}

// ComputeCornerSnap snaps window to the closest corner of workArea if within threshold pixels.
func ComputeCornerSnap(window Rect, workArea Rect, threshold int32, margin int32) (Rect, string, bool) {
	if threshold <= 0 {
		return window, pip.CornerNone, false
	}

	w := window.Width()
	h := window.Height()
	candidates := []string{
		pip.CornerTopLeft,
		pip.CornerTopRight,
		pip.CornerBottomLeft,
		pip.CornerBottomRight,
	}

	bestCorner := pip.CornerNone
	bestRect := window
	bestDist := float64(threshold) + 1.0

	for _, corner := range candidates {
		target := CornerRect(w, h, workArea, corner, margin)
		dist := cornerDistance(window, target, corner)
		if dist <= float64(threshold) && dist < bestDist {
			bestDist = dist
			bestCorner = corner
			bestRect = target
		}
	}

	return bestRect, bestCorner, bestCorner != pip.CornerNone
}

func cornerDistance(window Rect, target Rect, corner string) float64 {
	var dx, dy float64
	switch corner {
	case pip.CornerTopLeft:
		dx = float64(window.Left - target.Left)
		dy = float64(window.Top - target.Top)
	case pip.CornerTopRight:
		dx = float64(window.Right - target.Right)
		dy = float64(window.Top - target.Top)
	case pip.CornerBottomLeft:
		dx = float64(window.Left - target.Left)
		dy = float64(window.Bottom - target.Bottom)
	case pip.CornerBottomRight:
		dx = float64(window.Right - target.Right)
		dy = float64(window.Bottom - target.Bottom)
	}
	return math.Hypot(dx, dy)
}

// ApplyAspectRatioSizing adjusts rect during a WM_SIZING drag so width/height preserves aspect.
func ApplyAspectRatioSizing(rect Rect, edge uintptr, aspect float64, minWidth int32) Rect {
	if aspect <= 0 {
		return rect
	}
	if minWidth < 80 {
		minWidth = 80
	}
	minHeight := int32(math.Round(float64(minWidth) / aspect))
	if minHeight < 45 {
		minHeight = 45
	}

	if edge == EdgeTop || edge == EdgeBottom {
		return sizeFromHeight(rect, edge, aspect, minWidth, minHeight)
	}
	return sizeFromWidth(rect, edge, aspect, minWidth, minHeight)
}

func sizeFromHeight(rect Rect, edge uintptr, aspect float64, minWidth, minHeight int32) Rect {
	out := rect
	h := out.Height()
	if h < minHeight {
		h = minHeight
		if edge == EdgeTop {
			out.Top = out.Bottom - h
		} else {
			out.Bottom = out.Top + h
		}
	}
	w := int32(math.Round(float64(h) * aspect))
	if w < minWidth {
		w = minWidth
	}
	out.Right = out.Left + w
	return out
}

func sizeFromWidth(rect Rect, edge uintptr, aspect float64, minWidth, minHeight int32) Rect {
	out := rect
	w := out.Width()
	if w < minWidth {
		w = minWidth
		if isLeftEdge(edge) {
			out.Left = out.Right - w
		} else {
			out.Right = out.Left + w
		}
	}
	h := int32(math.Round(float64(w) / aspect))
	if h < minHeight {
		h = minHeight
	}
	if isTopEdge(edge) {
		out.Top = out.Bottom - h
	} else {
		out.Bottom = out.Top + h
	}
	return out
}

func isLeftEdge(edge uintptr) bool {
	return edge == EdgeLeft || edge == EdgeTopLeft || edge == EdgeBottomLeft
}

func isTopEdge(edge uintptr) bool {
	return edge == EdgeTop || edge == EdgeTopLeft || edge == EdgeTopRight
}

const cascadeStepPx int32 = 28

// ChooseInitialCardRect picks a non-overlapping corner or cascaded position inside workArea for a newly pinned card.
func ChooseInitialCardRect(
	width, height int32,
	workArea Rect,
	defaultCorner string,
	margin int32,
	existing []Rect,
) (Rect, string) {
	for _, corner := range orderedPlacementCorners(defaultCorner) {
		cand := CornerRect(width, height, workArea, corner, margin)
		if !overlapsAnyRect(cand, existing) {
			return cand, corner
		}
	}

	base := CornerRect(width, height, workArea, defaultCorner, margin)
	dx, dy := cascadeDirection(defaultCorner)
	for step := 1; step <= len(existing)+4; step++ {
		shift := int32(step) * cascadeStepPx
		candidate := Rect{
			Left:   base.Left + dx*shift,
			Top:    base.Top + dy*shift,
			Right:  base.Right + dx*shift,
			Bottom: base.Bottom + dy*shift,
		}
		clamped, _ := ClampToPaddedWorkArea(candidate, workArea, margin)
		if !overlapsAnyRect(clamped, existing) || step == len(existing)+4 {
			return clamped, pip.CornerNone
		}
	}
	return base, pip.CornerNone
}

func orderedPlacementCorners(defaultCorner string) []string {
	all := []string{
		pip.CornerTopRight,
		pip.CornerBottomRight,
		pip.CornerBottomLeft,
		pip.CornerTopLeft,
	}
	if !pip.IsPlacementCorner(defaultCorner) {
		return all
	}
	ordered := []string{defaultCorner}
	for _, corner := range all {
		if corner != defaultCorner {
			ordered = append(ordered, corner)
		}
	}
	return ordered
}

func cascadeDirection(corner string) (int32, int32) {
	switch corner {
	case pip.CornerTopLeft:
		return 1, 1
	case pip.CornerBottomLeft:
		return 1, -1
	case pip.CornerBottomRight:
		return -1, -1
	default:
		return -1, 1
	}
}

func overlapsAnyRect(target Rect, existing []Rect) bool {
	for _, other := range existing {
		if target.Left < other.Right && target.Right > other.Left &&
			target.Top < other.Bottom && target.Bottom > other.Top {
			return true
		}
	}
	return false
}
