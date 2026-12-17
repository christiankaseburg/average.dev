package win32

import "testing"

func TestBGRAToNRGBA(t *testing.T) {
	t.Parallel()

	// 1x2 BGRA buffer with explicit non-zero alpha
	withAlpha := []byte{
		10, 20, 30, 128,
		40, 50, 60, 255,
	}
	img := BGRAToNRGBA(withAlpha, 1, 2)
	if img.Pix[0] != 30 || img.Pix[1] != 20 || img.Pix[2] != 10 || img.Pix[3] != 128 {
		t.Fatalf("unexpected first pixel: %v", img.Pix[:4])
	}
	if img.Pix[4] != 60 || img.Pix[5] != 50 || img.Pix[6] != 40 || img.Pix[7] != 255 {
		t.Fatalf("unexpected second pixel: %v", img.Pix[4:8])
	}

	// 1x1 GDI buffer with zero alpha should promote alpha to 255
	opaqueGDI := []byte{11, 22, 33, 0}
	opaqueImg := BGRAToNRGBA(opaqueGDI, 1, 1)
	if opaqueImg.Pix[0] != 33 || opaqueImg.Pix[1] != 22 || opaqueImg.Pix[2] != 11 || opaqueImg.Pix[3] != 255 {
		t.Fatalf("expected alpha promoted to 255, got %v", opaqueImg.Pix[:4])
	}
}
