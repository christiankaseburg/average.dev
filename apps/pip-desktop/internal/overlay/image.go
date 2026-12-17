package overlay

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
)

// BGRAToNRGBA converts a 32-bit BGRA pixel buffer into a Go NRGBA image.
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

// RGBAToNRGBA converts a 32-bit RGBA pixel buffer into a Go NRGBA image.
func RGBAToNRGBA(rgba []byte, width, height int) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, width, height))
	copyLen := min(len(rgba), len(img.Pix))
	copy(img.Pix[:copyLen], rgba[:copyLen])
	return img
}

// EncodePreviewJPEGDataURL encodes img as a base64 JPEG data URL for the crop editor preview.
func EncodePreviewJPEGDataURL(img image.Image, quality int) (string, error) {
	if img == nil {
		return "", fmt.Errorf("cannot encode nil preview image")
	}
	var encoded bytes.Buffer
	if err := jpeg.Encode(&encoded, img, &jpeg.Options{Quality: quality}); err != nil {
		return "", fmt.Errorf("encode preview jpeg: %w", err)
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(encoded.Bytes()), nil
}

// EncodeIconPNGDataURL encodes img as a base64 PNG data URL for window list icons.
func EncodeIconPNGDataURL(img image.Image) (string, error) {
	if img == nil {
		return "", fmt.Errorf("cannot encode nil icon image")
	}
	var encoded bytes.Buffer
	if err := png.Encode(&encoded, img); err != nil {
		return "", fmt.Errorf("encode icon png: %w", err)
	}
	return "data:image/png;base64," + base64.StdEncoding.EncodeToString(encoded.Bytes()), nil
}
