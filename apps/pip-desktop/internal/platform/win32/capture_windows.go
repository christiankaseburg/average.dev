//go:build windows

package win32

import (
	"fmt"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	pwClientOnly        uintptr = 0x00000001
	pwRenderFullContent uintptr = 0x00000002
	previewJPEGQuality          = 82
)

// CapturePreview captures a still JPEG snapshot of targetWindowID for the interactive crop editor.
func (m *OverlayManager) CapturePreview(targetWindowID uint64, excludeTitlebar bool) (pip.WindowPreview, error) {
	target := uintptr(targetWindowID)
	if target == 0 || !isValidWindow(target) {
		return pip.WindowPreview{}, fmt.Errorf("target window is no longer available")
	}

	if isIconic(target) {
		_, _, _ = procShowWindow.Call(target, swShowNoActivate)
	}

	var bounds overlay.Rect
	var ok bool
	if excludeTitlebar {
		bounds, ok = getClientRect(target)
	} else {
		bounds, ok = getWindowRect(target)
	}
	if !ok || bounds.Width() <= 0 || bounds.Height() <= 0 {
		return pip.WindowPreview{}, fmt.Errorf("unable to read target window dimensions")
	}

	w := int(bounds.Width())
	h := int(bounds.Height())

	screenDC, _, _ := procGetDC.Call(0)
	if screenDC == 0 {
		return pip.WindowPreview{}, fmt.Errorf("GetDC failed")
	}
	defer func() { _, _, _ = procReleaseDC.Call(0, screenDC) }()

	memDC, _, _ := procCreateCompatibleDC.Call(screenDC)
	if memDC == 0 {
		return pip.WindowPreview{}, fmt.Errorf("CreateCompatibleDC failed")
	}
	defer func() { _, _, _ = procDeleteDC.Call(memDC) }()

	bmp, _, _ := procCreateCompatibleBitmap.Call(screenDC, uintptr(w), uintptr(h))
	if bmp == 0 {
		return pip.WindowPreview{}, fmt.Errorf("CreateCompatibleBitmap failed")
	}
	defer func() { _, _, _ = procDeleteObject.Call(bmp) }()

	prevObj, _, _ := procSelectObject.Call(memDC, bmp)
	defer func() { _, _, _ = procSelectObject.Call(memDC, prevObj) }()

	flags := pwRenderFullContent
	if excludeTitlebar {
		flags |= pwClientOnly
	}
	ret, _, _ := procPrintWindow.Call(target, memDC, flags)
	if ret == 0 {
		return pip.WindowPreview{}, fmt.Errorf("PrintWindow failed for target window")
	}

	pixels := make([]byte, w*h*4)
	bih := bitmapInfoHeader{
		biSize:        uint32(unsafe.Sizeof(bitmapInfoHeader{})),
		biWidth:       int32(w),
		biHeight:      -int32(h),
		biPlanes:      1,
		biBitCount:    32,
		biCompression: biRGB,
	}

	lines, _, _ := procGetDIBits.Call(
		memDC,
		bmp,
		0,
		uintptr(h),
		uintptr(unsafe.Pointer(&pixels[0])),
		uintptr(unsafe.Pointer(&bih)),
		uintptr(dibRGBColors),
	)
	if lines == 0 {
		return pip.WindowPreview{}, fmt.Errorf("GetDIBits failed")
	}

	img := overlay.BGRAToNRGBA(pixels, w, h)
	dataURL, err := overlay.EncodePreviewJPEGDataURL(img, previewJPEGQuality)
	if err != nil {
		return pip.WindowPreview{}, err
	}

	return pip.WindowPreview{
		WindowID: targetWindowID,
		ImageURL: dataURL,
		Width:    w,
		Height:   h,
	}, nil
}
