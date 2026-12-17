package overlay

import "testing"

func readPixelAt(pixels []byte, width, x, y int, order PixelOrder) premulPixel {
	offset := (y*width + x) * 4
	if order == PixelOrderRGBA {
		return premulPixel{
			r: pixels[offset],
			g: pixels[offset+1],
			b: pixels[offset+2],
			a: pixels[offset+3],
		}
	}
	return premulPixel{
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

	for _, order := range []PixelOrder{PixelOrderBGRA, PixelOrderRGBA} {
		buf := make([]byte, width*height*4)
		RenderPaddingGuidePixels(buf, width, height, margin, order)

		if got := readPixelAt(buf, width, width/2, height/2, order); got != (premulPixel{}) {
			t.Fatalf("order %d: expected transparent center pixel, got %+v", order, got)
		}

		if got := readPixelAt(buf, width, 2, 0, order); got != guideStripePixel {
			t.Fatalf("order %d: expected caution stripe pixel at (2,0), got %+v", order, got)
		}
		if got := readPixelAt(buf, width, 8, 0, order); got != guideBandFillPixel {
			t.Fatalf("order %d: expected band fill pixel at (8,0), got %+v", order, got)
		}

		if got := readPixelAt(buf, width, 0, height-1, order); !isBandPixel(got) {
			t.Fatalf("order %d: expected bottom padding band pixel, got %+v", order, got)
		}
		if got := readPixelAt(buf, width, 0, height/2, order); !isBandPixel(got) {
			t.Fatalf("order %d: expected left padding band pixel, got %+v", order, got)
		}
		if got := readPixelAt(buf, width, width-1, height/2, order); !isBandPixel(got) {
			t.Fatalf("order %d: expected right padding band pixel, got %+v", order, got)
		}

		if got := readPixelAt(buf, width, margin, margin, order); got != guideCornerPixel {
			t.Fatalf("order %d: expected inner safe-area corner pixel %+v, got %+v", order, guideCornerPixel, got)
		}
		if got := readPixelAt(buf, width, width/2, margin, order); got != guideBorderPixel {
			t.Fatalf("order %d: expected inner safe-area border pixel %+v, got %+v", order, guideBorderPixel, got)
		}

		RenderPaddingGuidePixels(buf, width, height, 0, order)
		if got := readPixelAt(buf, width, width/2, height/2, order); got != (premulPixel{}) {
			t.Fatalf("order %d: expected transparent center pixel for 0 margin, got %+v", order, got)
		}
		if got := readPixelAt(buf, width, 0, 0, order); got != guideCornerPixel {
			t.Fatalf("order %d: expected outer corner pixel for 0 margin %+v, got %+v", order, guideCornerPixel, got)
		}
	}
}

func TestRenderPaddingGuidePixelByteLayout(t *testing.T) {
	t.Parallel()

	bgra := make([]byte, 16*16*4)
	rgba := make([]byte, 16*16*4)
	RenderPaddingGuidePixels(bgra, 16, 16, 0, PixelOrderBGRA)
	RenderPaddingGuidePixels(rgba, 16, 16, 0, PixelOrderRGBA)

	// Corner pixel at (0,0) is #38BDF8 -> r=0x38, g=0xBD, b=0xF8, a=0xFF.
	if bgra[0] != 0xF8 || bgra[1] != 0xBD || bgra[2] != 0x38 || bgra[3] != 0xFF {
		t.Fatalf("unexpected BGRA corner bytes: %v", bgra[:4])
	}
	if rgba[0] != 0x38 || rgba[1] != 0xBD || rgba[2] != 0xF8 || rgba[3] != 0xFF {
		t.Fatalf("unexpected RGBA corner bytes: %v", rgba[:4])
	}
}

func isBandPixel(px premulPixel) bool {
	return px == guideStripePixel || px == guideBandFillPixel
}
