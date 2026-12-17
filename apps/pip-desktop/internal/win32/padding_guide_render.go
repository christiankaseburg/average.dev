package win32

const (
	guideBorderThickness = 2
	guideCornerArmLen    = 20
	guideCornerThickness = 3
	guideStripePeriod    = 16
	guideStripeWidth     = 6
)

type bgraPixel struct {
	b byte
	g byte
	r byte
	a byte
}

var (
	guideBandFillPixel = premulBGRA(0x00, 0x78, 0xD4, 34)
	guideStripePixel   = premulBGRA(0x00, 0x78, 0xD4, 145)
	guideBorderPixel   = premulBGRA(0x00, 0x78, 0xD4, 220)
	guideCornerPixel   = premulBGRA(0x38, 0xBD, 0xF8, 255)
)

func premulBGRA(r, g, b, a byte) bgraPixel {
	alpha := int(a)
	return bgraPixel{
		b: byte((int(b)*alpha + 127) / 255),
		g: byte((int(g)*alpha + 127) / 255),
		r: byte((int(r)*alpha + 127) / 255),
		a: a,
	}
}

// renderPaddingGuidePixels paints caution-zone diagonal blue stripes across the outer margin bands
// and outlines the inner safe-area boundary while keeping the center transparent.
func renderPaddingGuidePixels(pixels []byte, width, height, margin int) {
	if width <= 0 || height <= 0 || len(pixels) < width*height*4 {
		return
	}

	clear(pixels[:width*height*4])

	margin = max(0, min(margin, min(width, height)/2))
	if margin > 0 {
		fillPaddingBand(pixels, width, 0, 0, width, margin)
		fillPaddingBand(pixels, width, 0, height-margin, width, height)
		fillPaddingBand(pixels, width, 0, margin, margin, height-margin)
		fillPaddingBand(pixels, width, width-margin, margin, width, height-margin)
	}

	safeLeft, safeTop := margin, margin
	safeRight, safeBottom := width-margin, height-margin
	if safeRight-safeLeft < 2 || safeBottom-safeTop < 2 {
		return
	}

	drawSafeAreaBorder(pixels, width, safeLeft, safeTop, safeRight, safeBottom)
	drawCornerBrackets(pixels, width, safeLeft, safeTop, safeRight, safeBottom)
}

func isCautionStripe(x, y int) bool {
	return ((x + y) % guideStripePeriod) < guideStripeWidth
}

func fillPaddingBand(pixels []byte, stride, x0, y0, x1, y1 int) {
	for y := y0; y < y1; y++ {
		for x := x0; x < x1; x++ {
			px := guideBandFillPixel
			if isCautionStripe(x, y) {
				px = guideStripePixel
			}
			setPixel(pixels, stride, x, y, px)
		}
	}
}

func drawSafeAreaBorder(pixels []byte, stride, left, top, right, bottom int) {
	t := min(guideBorderThickness, min(right-left, bottom-top)/2)
	fillSolidRect(pixels, stride, left, top, right, top+t, guideBorderPixel)
	fillSolidRect(pixels, stride, left, bottom-t, right, bottom, guideBorderPixel)
	fillSolidRect(pixels, stride, left, top, left+t, bottom, guideBorderPixel)
	fillSolidRect(pixels, stride, right-t, top, right, bottom, guideBorderPixel)
}

func drawCornerBrackets(pixels []byte, stride, left, top, right, bottom int) {
	arm := min(guideCornerArmLen, min(right-left, bottom-top))
	t := min(guideCornerThickness, arm)

	// Top-left & Top-right
	fillSolidRect(pixels, stride, left, top, left+arm, top+t, guideCornerPixel)
	fillSolidRect(pixels, stride, left, top, left+t, top+arm, guideCornerPixel)
	fillSolidRect(pixels, stride, right-arm, top, right, top+t, guideCornerPixel)
	fillSolidRect(pixels, stride, right-t, top, right, top+arm, guideCornerPixel)

	// Bottom-left & Bottom-right
	fillSolidRect(pixels, stride, left, bottom-t, left+arm, bottom, guideCornerPixel)
	fillSolidRect(pixels, stride, left, bottom-arm, left+t, bottom, guideCornerPixel)
	fillSolidRect(pixels, stride, right-arm, bottom-t, right, bottom, guideCornerPixel)
	fillSolidRect(pixels, stride, right-t, bottom-arm, right, bottom, guideCornerPixel)
}

func fillSolidRect(pixels []byte, stride, x0, y0, x1, y1 int, px bgraPixel) {
	for y := y0; y < y1; y++ {
		for x := x0; x < x1; x++ {
			setPixel(pixels, stride, x, y, px)
		}
	}
}

func setPixel(pixels []byte, stride, x, y int, px bgraPixel) {
	offset := (y*stride + x) * 4
	pixels[offset] = px.b
	pixels[offset+1] = px.g
	pixels[offset+2] = px.r
	pixels[offset+3] = px.a
}
