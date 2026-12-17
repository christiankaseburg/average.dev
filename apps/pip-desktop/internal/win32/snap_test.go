package win32

import (
	"math"
	"testing"

	"average.dev/apps/pip-desktop/internal/pip"
)

func TestComputeCornerSnapPrimaryAndNegativeMonitor(t *testing.T) {
	t.Parallel()

	leftMonitor := Rect{Left: -1920, Top: 0, Right: 0, Bottom: 1080}

	nearTopLeft := Rect{Left: -1895, Top: 22, Right: -1515, Bottom: 262}
	snapped, corner, ok := ComputeCornerSnap(nearTopLeft, leftMonitor, 36, 16)
	if !ok || corner != pip.CornerTopLeft {
		t.Fatalf("expected top-left snap, got ok=%v corner=%q", ok, corner)
	}
	if snapped.Left != -1904 || snapped.Top != 16 || snapped.Width() != 380 || snapped.Height() != 240 {
		t.Fatalf("unexpected snapped rect: %+v", snapped)
	}

	nearBottomRight := Rect{Left: -410, Top: 810, Right: -30, Bottom: 1050}
	snappedBR, cornerBR, okBR := ComputeCornerSnap(nearBottomRight, leftMonitor, 36, 16)
	if !okBR || cornerBR != pip.CornerBottomRight {
		t.Fatalf("expected bottom-right snap, got ok=%v corner=%q", okBR, cornerBR)
	}
	if snappedBR.Right != -16 || snappedBR.Bottom != 1064 {
		t.Fatalf("unexpected bottom-right rect: %+v", snappedBR)
	}

	center := Rect{Left: -1150, Top: 400, Right: -770, Bottom: 640}
	_, cornerCenter, okCenter := ComputeCornerSnap(center, leftMonitor, 36, 16)
	if okCenter || cornerCenter != pip.CornerNone {
		t.Fatalf("expected no snap in center, got ok=%v corner=%q", okCenter, cornerCenter)
	}
}

func TestApplyAspectRatioSizingAllEdges(t *testing.T) {
	t.Parallel()

	aspect := 16.0 / 9.0
	base := Rect{Left: 100, Top: 100, Right: 500, Bottom: 400}

	cases := []struct {
		name string
		edge uintptr
	}{
		{name: "bottom-right", edge: EdgeBottomRight},
		{name: "top-left", edge: EdgeTopLeft},
		{name: "top-right", edge: EdgeTopRight},
		{name: "bottom-left", edge: EdgeBottomLeft},
		{name: "bottom", edge: EdgeBottom},
		{name: "top", edge: EdgeTop},
	}

	for _, tc := range cases {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got := ApplyAspectRatioSizing(base, tc.edge, aspect, 160)
			ratio := float64(got.Width()) / float64(got.Height())
			if math.Abs(ratio-aspect) > 0.02 {
				t.Fatalf("edge %s produced ratio %.3f (rect %+v), expected %.3f", tc.name, ratio, got, aspect)
			}
		})
	}

	tooSmall := Rect{Left: 200, Top: 200, Right: 240, Bottom: 220}
	clamped := ApplyAspectRatioSizing(tooSmall, EdgeLeft, aspect, 160)
	if clamped.Width() != 160 || clamped.Right != 240 {
		t.Fatalf("expected minWidth 160 anchored at Right=240, got %+v", clamped)
	}
}

func TestPaddedWorkArea(t *testing.T) {
	t.Parallel()

	primary := Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1040}
	if got := PaddedWorkArea(primary, 0); got != primary {
		t.Fatalf("expected unchanged rect for 0 margin, got %+v", got)
	}
	if got := PaddedWorkArea(primary, -10); got != primary {
		t.Fatalf("expected negative margin clamped to 0, got %+v", got)
	}

	inset := PaddedWorkArea(primary, 24)
	if inset != (Rect{Left: 24, Top: 24, Right: 1896, Bottom: 1016}) {
		t.Fatalf("unexpected padded rect: %+v", inset)
	}

	secondary := Rect{Left: -1920, Top: 0, Right: 0, Bottom: 1080}
	insetSec := PaddedWorkArea(secondary, 16)
	if insetSec != (Rect{Left: -1904, Top: 16, Right: -16, Bottom: 1064}) {
		t.Fatalf("unexpected secondary padded rect: %+v", insetSec)
	}

	tiny := Rect{Left: 0, Top: 0, Right: 100, Bottom: 80}
	collapsed := PaddedWorkArea(tiny, 128)
	if collapsed.Left > collapsed.Right || collapsed.Top > collapsed.Bottom {
		t.Fatalf("expected non-inverted bounds for huge margin, got %+v", collapsed)
	}
	if collapsed != (Rect{Left: 50, Top: 40, Right: 50, Bottom: 40}) {
		t.Fatalf("expected midpoint collapse, got %+v", collapsed)
	}
}

func TestClampToPaddedWorkArea(t *testing.T) {
	t.Parallel()

	primary := Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1040}
	const margin int32 = 24

	inside := Rect{Left: 400, Top: 300, Right: 780, Bottom: 540}
	if got, changed := ClampToPaddedWorkArea(inside, primary, margin); changed || got != inside {
		t.Fatalf("expected inside rect unchanged, got %+v changed=%v", got, changed)
	}

	pastLeft := Rect{Left: 4, Top: 300, Right: 384, Bottom: 540}
	gotLeft, changedLeft := ClampToPaddedWorkArea(pastLeft, primary, margin)
	if !changedLeft || gotLeft != (Rect{Left: 24, Top: 300, Right: 404, Bottom: 540}) {
		t.Fatalf("unexpected left clamp: %+v changed=%v", gotLeft, changedLeft)
	}

	pastRight := Rect{Left: 1550, Top: 300, Right: 1930, Bottom: 540}
	gotRight, changedRight := ClampToPaddedWorkArea(pastRight, primary, margin)
	if !changedRight || gotRight != (Rect{Left: 1516, Top: 300, Right: 1896, Bottom: 540}) {
		t.Fatalf("unexpected right clamp: %+v changed=%v", gotRight, changedRight)
	}

	pastTop := Rect{Left: 400, Top: -10, Right: 780, Bottom: 230}
	gotTop, changedTop := ClampToPaddedWorkArea(pastTop, primary, margin)
	if !changedTop || gotTop != (Rect{Left: 400, Top: 24, Right: 780, Bottom: 264}) {
		t.Fatalf("unexpected top clamp: %+v changed=%v", gotTop, changedTop)
	}

	pastBottom := Rect{Left: 400, Top: 810, Right: 780, Bottom: 1050}
	gotBottom, changedBottom := ClampToPaddedWorkArea(pastBottom, primary, margin)
	if !changedBottom || gotBottom != (Rect{Left: 400, Top: 776, Right: 780, Bottom: 1016}) {
		t.Fatalf("unexpected bottom clamp: %+v changed=%v", gotBottom, changedBottom)
	}

	secondary := Rect{Left: -1920, Top: 0, Right: 0, Bottom: 1080}
	pastSecRight := Rect{Left: -370, Top: 300, Right: 10, Bottom: 540}
	gotSec, changedSec := ClampToPaddedWorkArea(pastSecRight, secondary, 16)
	if !changedSec || gotSec != (Rect{Left: -396, Top: 300, Right: -16, Bottom: 540}) {
		t.Fatalf("unexpected secondary monitor clamp: %+v changed=%v", gotSec, changedSec)
	}
}

func TestChooseInitialCardRectMultiPlacement(t *testing.T) {
	t.Parallel()

	workArea := Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}
	const w, h, margin int32 = 380, 240, 16

	// First card lands in the default corner.
	r1, c1 := ChooseInitialCardRect(w, h, workArea, pip.CornerTopRight, margin, nil)
	if c1 != pip.CornerTopRight {
		t.Fatalf("expected first card in top-right, got %q", c1)
	}

	// Second card picks an unoccupied corner instead of overlapping r1.
	r2, c2 := ChooseInitialCardRect(w, h, workArea, pip.CornerTopRight, margin, []Rect{r1})
	if c2 == pip.CornerTopRight || c2 == pip.CornerNone || r2 == r1 {
		t.Fatalf("expected second card in another open corner, got corner=%q rect=%+v", c2, r2)
	}

	// Fill all 4 corners and verify 5th card cascades without matching any existing corner.
	r3, _ := ChooseInitialCardRect(w, h, workArea, pip.CornerTopRight, margin, []Rect{r1, r2})
	r4, _ := ChooseInitialCardRect(w, h, workArea, pip.CornerTopRight, margin, []Rect{r1, r2, r3})
	r5, c5 := ChooseInitialCardRect(w, h, workArea, pip.CornerTopRight, margin, []Rect{r1, r2, r3, r4})
	if c5 != pip.CornerNone {
		t.Fatalf("expected cascaded 5th card to have CornerNone, got %q", c5)
	}
	for i, existing := range []Rect{r1, r2, r3, r4} {
		if r5 == existing {
			t.Fatalf("expected cascaded 5th card %+v not to match card %d %+v", r5, i, existing)
		}
	}
}
