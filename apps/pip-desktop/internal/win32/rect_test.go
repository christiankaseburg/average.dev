package win32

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
		want uintptr
	}{
		{name: "top-left", x: 102, y: 102, want: HTTopLeft},
		{name: "top-right", x: 496, y: 103, want: HTTopRight},
		{name: "bottom-left", x: 104, y: 336, want: HTBottomLeft},
		{name: "bottom-right", x: 495, y: 338, want: HTBottomRight},
		{name: "left", x: 102, y: 200, want: HTLeft},
		{name: "right", x: 495, y: 200, want: HTRight},
		{name: "top", x: 250, y: 104, want: HTTop},
		{name: "bottom", x: 250, y: 335, want: HTBottom},
		{name: "center caption", x: 250, y: 200, want: HTCaption},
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
