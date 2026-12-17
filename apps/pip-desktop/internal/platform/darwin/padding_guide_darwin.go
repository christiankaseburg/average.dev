//go:build darwin

package darwin

/*
#include "darwin_cgo.h"
*/
import "C"
import (
	"unsafe"

	"average.dev/apps/pip-desktop/internal/overlay"
)

func (m *OverlayManager) syncPaddingGuide(visible bool, workArea overlay.Rect, primaryH float64, margin int32) {
	m.guideMu.Lock()
	defer m.guideMu.Unlock()

	if !visible {
		if m.guideRef != nil && m.guideShown {
			C.peekbox_darwin_guide_hide(m.guideRef)
			m.guideShown = false
		}
		return
	}

	if m.guideRef == nil {
		m.guideRef = C.peekbox_darwin_guide_create()
	}
	if m.guideRef == nil {
		return
	}

	w := int(workArea.Width())
	h := int(workArea.Height())
	if w < 2 || h < 2 {
		C.peekbox_darwin_guide_hide(m.guideRef)
		m.guideShown = false
		return
	}

	pixels := make([]byte, w*h*4)
	overlay.RenderPaddingGuidePixels(pixels, w, h, int(margin), overlay.PixelOrderRGBA)
	ax, ay, aw, ah := TopLeftRectToAppKit(workArea, primaryH)
	C.peekbox_darwin_guide_show(
		m.guideRef,
		C.double(ax),
		C.double(ay),
		C.double(aw),
		C.double(ah),
		(*C.uint8_t)(unsafe.Pointer(&pixels[0])),
		C.int(w),
		C.int(h),
	)
	m.guideShown = true
}
