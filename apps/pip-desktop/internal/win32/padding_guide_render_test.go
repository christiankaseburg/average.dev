package win32

import "testing"

func readPixelAt(pixels []byte, width, x, y int) bgraPixel {
	offset := (y*width + x) * 4
	return bgraPixel{
		b: pixels[offset],
		g: pixels[offset+1],
		r: pixels[offset+2],
		a: pixels[offset+3],
	}
}

func TestRenderPaddingGuidePixels(t *testing.T) {
	t.Parallel()

	const (
		width  = 120
		height = 80
		margin = 16
	)
	buf := make([]byte, width*height*4)
	renderPaddingGuidePixels(buf, width, height, margin)

	// Center safe area stays completely transparent.
	if got := readPixelAt(buf, width, width/2, height/2); got != (bgraPixel{}) {
		t.Fatalf("expected transparent center pixel, got %+v", got)
	}

	// Top padding band alternates between caution stripe and translucent blue fill.
	if got := readPixelAt(buf, width, 2, 0); got != guideStripePixel {
		t.Fatalf("expected caution stripe pixel at (2,0), got %+v", got)
	}
	if got := readPixelAt(buf, width, 8, 0); got != guideBandFillPixel {
		t.Fatalf("expected band fill pixel at (8,0), got %+v", got)
	}

	// Bottom, left, and right padding bands also render stripes/fill.
	if got := readPixelAt(buf, width, 0, height-1); !isBandPixel(got) {
		t.Fatalf("expected bottom padding band pixel, got %+v", got)
	}
	if got := readPixelAt(buf, width, 0, height/2); !isBandPixel(got) {
		t.Fatalf("expected left padding band pixel, got %+v", got)
	}
	if got := readPixelAt(buf, width, width-1, height/2); !isBandPixel(got) {
		t.Fatalf("expected right padding band pixel, got %+v", got)
	}

	// Inner safe-area corners and border align with margin inset.
	if got := readPixelAt(buf, width, margin, margin); got != guideCornerPixel {
		t.Fatalf("expected inner safe-area corner pixel %+v, got %+v", guideCornerPixel, got)
	}
	if got := readPixelAt(buf, width, width/2, margin); got != guideBorderPixel {
		t.Fatalf("expected inner safe-area border pixel %+v, got %+v", guideBorderPixel, got)
	}

	// Zero margin leaves center transparent and places corner brackets on outer edge.
	renderPaddingGuidePixels(buf, width, height, 0)
	if got := readPixelAt(buf, width, width/2, height/2); got != (bgraPixel{}) {
		t.Fatalf("expected transparent center pixel for 0 margin, got %+v", got)
	}
	if got := readPixelAt(buf, width, 0, 0); got != guideCornerPixel {
		t.Fatalf("expected outer corner pixel for 0 margin %+v, got %+v", guideCornerPixel, got)
	}
}

func isBandPixel(px bgraPixel) bool {
	return px == guideStripePixel || px == guideBandFillPixel
}
