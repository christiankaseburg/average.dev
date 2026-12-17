package overlay

const (
	guideBorderThickness = 2
	guideCornerArmLen    = 20
	guideCornerThickness = 3
	guideStripePeriod    = 16
	guideStripeWidth     = 6
)

// PixelOrder specifies the 32-bit channel layout expected by the host graphics API.
type PixelOrder uint8

const (
	// PixelOrderBGRA writes bytes in B, G, R, A order (e.g. Win32 DIB sections).
	PixelOrderBGRA PixelOrder = iota
	// PixelOrderRGBA writes bytes in R, G, B, A order (e.g. macOS CGImage/NSBitmapImageRep).
	PixelOrderRGBA
)

type premulPixel struct {
	r byte
	g byte
	b byte
	a byte
}

var (
	guideBandFillPixel = premulColor(0x00, 0x78, 0xD4, 34)
	guideStripePixel   = premulColor(0x00, 0x78, 0xD4, 145)
	guideBorderPixel   = premulColor(0x00, 0x78, 0xD4, 220)
	guideCornerPixel   = premulColor(0x38, 0xBD, 0xF8, 255)
)

func premulColor(r, g, b, a byte) premulPixel {
	alpha := int(a)
	return premulPixel{
		r: byte((int(r)*alpha + 127) / 255),
		g: byte((int(g)*alpha + 127) / 255),
		b: byte((int(b)*alpha + 127) / 255),
		a: a,
	}
}

// RenderPaddingGuidePixels paints caution-zone diagonal blue stripes across the outer margin bands
// and outlines the inner safe-area boundary while keeping the center transparent.
func RenderPaddingGuidePixels(pixels []byte, width, height, margin int, order PixelOrder) {
	if width <= 0 || height <= 0 || len(pixels) < width*height*4 {
		return
	}

	clear(pixels[:width*height*4])

	margin = max(0, min(margin, min(width, height)/2))
	if margin > 0 {
		fillPaddingBand(pixels, width, 0, 0, width, margin, order)
		fillPaddingBand(pixels, width, 0, height-margin, width, height, order)
		fillPaddingBand(pixels, width, 0, margin, margin, height-margin, order)
		fillPaddingBand(pixels, width, width-margin, margin, width, height-margin, order)
	}

	safeLeft, safeTop := margin, margin
	safeRight, safeBottom := width-margin, height-margin
	if safeRight-safeLeft < 2 || safeBottom-safeTop < 2 {
		return
	}

	drawSafeAreaBorder(pixels, width, safeLeft, safeTop, safeRight, safeBottom, order)
	drawCornerBrackets(pixels, width, safeLeft, safeTop, safeRight, safeBottom, order)
}

func isCautionStripe(x, y int) bool {
	return ((x + y) % guideStripePeriod) < guideStripeWidth
}

func fillPaddingBand(pixels []byte, stride, x0, y0, x1, y1 int, order PixelOrder) {
	for y := y0; y < y1; y++ {
		for x := x0; x < x1; x++ {
			px := guideBandFillPixel
			if isCautionStripe(x, y) {
				px = guideStripePixel
			}
			setPixel(pixels, stride, x, y, px, order)
		}
	}
}

func drawSafeAreaBorder(pixels []byte, stride, left, top, right, bottom int, order PixelOrder) {
	t := min(guideBorderThickness, min(right-left, bottom-top)/2)
	fillSolidRect(pixels, stride, left, top, right, top+t, guideBorderPixel, order)
	fillSolidRect(pixels, stride, left, bottom-t, right, bottom, guideBorderPixel, order)
	fillSolidRect(pixels, stride, left, top, left+t, bottom, guideBorderPixel, order)
	fillSolidRect(pixels, stride, right-t, top, right, bottom, guideBorderPixel, order)
}

func drawCornerBrackets(pixels []byte, stride, left, top, right, bottom int, order PixelOrder) {
	arm := min(guideCornerArmLen, min(right-left, bottom-top))
	t := min(guideCornerThickness, arm)

	fillSolidRect(pixels, stride, left, top, left+arm, top+t, guideCornerPixel, order)
	fillSolidRect(pixels, stride, left, top, left+t, top+arm, guideCornerPixel, order)
	fillSolidRect(pixels, stride, right-arm, top, right, top+t, guideCornerPixel, order)
	fillSolidRect(pixels, stride, right-t, top, right, top+arm, guideCornerPixel, order)

	fillSolidRect(pixels, stride, left, bottom-t, left+arm, bottom, guideCornerPixel, order)
	fillSolidRect(pixels, stride, left, bottom-arm, left+t, bottom, guideCornerPixel, order)
	fillSolidRect(pixels, stride, right-arm, bottom-t, right, bottom, guideCornerPixel, order)
	fillSolidRect(pixels, stride, right-t, bottom-arm, right, bottom, guideCornerPixel, order)
}

func fillSolidRect(pixels []byte, stride, x0, y0, x1, y1 int, px premulPixel, order PixelOrder) {
	for y := y0; y < y1; y++ {
		for x := x0; x < x1; x++ {
			setPixel(pixels, stride, x, y, px, order)
		}
	}
}

func setPixel(pixels []byte, stride, x, y int, px premulPixel, order PixelOrder) {
	offset := (y*stride + x) * 4
	if order == PixelOrderRGBA {
		pixels[offset] = px.r
		pixels[offset+1] = px.g
		pixels[offset+2] = px.b
		pixels[offset+3] = px.a
		return
	}
	pixels[offset] = px.b
	pixels[offset+1] = px.g
	pixels[offset+2] = px.r
	pixels[offset+3] = px.a
}
