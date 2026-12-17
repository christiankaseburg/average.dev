package win32

import "image"

// BGRAToNRGBA converts a 32-bit BGRA Win32 DIB buffer into a Go NRGBA image.
// When all alpha bytes are zero (common for opaque GDI bitmaps), pixels are promoted to full alpha.
func BGRAToNRGBA(bgra []byte, width, height int) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, width, height))
	hasAlpha := false
	for i := 0; i+3 < len(bgra) && i+3 < len(img.Pix); i += 4 {
		b := bgra[i]
		g := bgra[i+1]
		r := bgra[i+2]
		a := bgra[i+3]
		if a != 0 {
			hasAlpha = true
		}
		img.Pix[i] = r
		img.Pix[i+1] = g
		img.Pix[i+2] = b
		img.Pix[i+3] = a
	}
	if !hasAlpha {
		for i := 3; i < len(img.Pix); i += 4 {
			img.Pix[i] = 255
		}
	}
	return img
}
