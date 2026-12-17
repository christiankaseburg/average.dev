//go:build darwin

package darwin

/*
#include <stdlib.h>
#include "darwin_cgo.h"
*/
import "C"
import (
	"fmt"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
	"average.dev/apps/pip-desktop/internal/pip"
)

const previewJPEGQuality = 82

// CapturePreview captures a still JPEG snapshot of targetWindowID using macOS 14+ ScreenCaptureKit.
func (m *OverlayManager) CapturePreview(targetWindowID uint64, _ bool) (pip.WindowPreview, error) {
	if targetWindowID == 0 || !bool(C.peekbox_darwin_is_window_alive(C.uint64_t(targetWindowID))) {
		return pip.WindowPreview{}, fmt.Errorf("target window is no longer available")
	}

	res := C.peekbox_darwin_capture_preview(C.uint64_t(targetWindowID))
	defer C.peekbox_darwin_free_image_result(res)

	if res.errorMessage != nil {
		return pip.WindowPreview{}, fmt.Errorf("%s", C.GoString(res.errorMessage))
	}
	if res.rgbaBytes == nil || res.width <= 0 || res.height <= 0 || res.byteLen <= 0 {
		return pip.WindowPreview{}, fmt.Errorf("unable to capture window preview")
	}

	rgba := C.GoBytes(unsafe.Pointer(res.rgbaBytes), res.byteLen)
	img := overlay.RGBAToNRGBA(rgba, int(res.width), int(res.height))
	dataURL, err := overlay.EncodePreviewJPEGDataURL(img, previewJPEGQuality)
	if err != nil {
		return pip.WindowPreview{}, err
	}

	return pip.WindowPreview{
		WindowID: targetWindowID,
		ImageURL: dataURL,
		Width:    int(res.width),
		Height:   int(res.height),
	}, nil
}
