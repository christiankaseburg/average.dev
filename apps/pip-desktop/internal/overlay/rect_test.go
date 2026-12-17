package overlay

import "testing"

func TestRectDimensionsAndConversion(t *testing.T) {
	t.Parallel()

	r := Rect{Left: -100, Top: 50, Right: 280, Bottom: 290}
	if r.Width() != 380 || r.Height() != 240 {
		t.Fatalf("unexpected rect dimensions: %dx%d", r.Width(), r.Height())
	}
	dto := r.ToOverlayRect()
	if dto.X != -100 || dto.Y != 50 || dto.Width != 380 || dto.Height != 240 {
		t.Fatalf("unexpected OverlayRect conversion: %+v", dto)
	}
}

func TestHitTestBorder(t *testing.T) {
	t.Parallel()

	rect := Rect{Left: 100, Top: 100, Right: 500, Bottom: 340}
	const border = int32(8)

	cases := []struct {
		name string
		x    int32
		y    int32
		want HitRegion
	}{
		{name: "top-left", x: 102, y: 102, want: HitTopLeft},
		{name: "top-right", x: 496, y: 103, want: HitTopRight},
		{name: "bottom-left", x: 104, y: 336, want: HitBottomLeft},
		{name: "bottom-right", x: 495, y: 338, want: HitBottomRight},
		{name: "left", x: 102, y: 200, want: HitLeft},
		{name: "right", x: 495, y: 200, want: HitRight},
		{name: "top", x: 250, y: 104, want: HitTop},
		{name: "bottom", x: 250, y: 335, want: HitBottom},
		{name: "center move", x: 250, y: 200, want: HitMove},
	}

	for _, tc := range cases {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := HitTestBorder(tc.x, tc.y, rect, border); got != tc.want {
				t.Fatalf("HitTestBorder(%d, %d) = %d, want %d", tc.x, tc.y, got, tc.want)
			}
		})
	}
}
