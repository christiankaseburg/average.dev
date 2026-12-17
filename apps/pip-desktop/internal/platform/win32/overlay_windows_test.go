//go:build windows

package win32

import (
	"average.dev/apps/pip-desktop/internal/overlay"
	"encoding/binary"
	"testing"

	"average.dev/apps/pip-desktop/internal/pip"
)

func TestOverlayManagerAndEnumeratorLifecycle(t *testing.T) {
	t.Parallel()

	mgr, err := NewOverlayManager(pip.PipSettings{
		Opacity:            0.75,
		LockAspectRatio:    true,
		ExcludeTitlebar:    true,
		SnapEnabled:        true,
		SnapMarginPx:       16,
		SnapThresholdPx:    36,
		DefaultWidthPx:     380,
		DefaultCorner:      pip.CornerTopRight,
		ClickThroughHotkey: "Alt+Shift+T",
	})
	if err != nil {
		t.Fatalf("NewOverlayManager failed: %v", err)
	}
	defer func() {
		if closeErr := mgr.Close(); closeErr != nil {
			t.Errorf("Close failed: %v", closeErr)
		}
	}()

	snap := mgr.Snapshot()
	if len(snap.Cards) != 0 || snap.FocusedPinID != "" {
		t.Fatalf("expected idle overlay snapshot, got %+v", snap)
	}

	if guideErr := mgr.SetPaddingGuideVisible(true); guideErr != nil {
		t.Fatalf("SetPaddingGuideVisible(true) failed: %v", guideErr)
	}
	if guideErr := mgr.SetPaddingGuideVisible(false); guideErr != nil {
		t.Fatalf("SetPaddingGuideVisible(false) failed: %v", guideErr)
	}

	enumerator := NewDesktopEnumerator()
	windowsList, enumErr := enumerator.ListWindows()
	if enumErr != nil {
		t.Fatalf("ListWindows failed: %v", enumErr)
	}
	t.Logf("enumerated %d top-level desktop windows", len(windowsList))
}

func TestPackDWMThumbnailPropertiesLayout(t *testing.T) {
	t.Parallel()

	packed := packDWMThumbnailProperties(dwmThumbnailProps{
		dwFlags:               dwmTnpRectDestination | dwmTnpOpacity | dwmTnpVisible,
		rcDestination:         overlay.Rect{Left: 10, Top: 20, Right: 390, Bottom: 260},
		rcSource:              overlay.Rect{Left: 1, Top: 2, Right: 100, Bottom: 200},
		opacity:               200,
		fVisible:              true,
		fSourceClientAreaOnly: false,
	})

	if len(packed) != 45 {
		t.Fatalf("expected 45-byte packed struct, got %d", len(packed))
	}
	if gotFlags := binary.LittleEndian.Uint32(packed[0:4]); gotFlags != (dwmTnpRectDestination | dwmTnpOpacity | dwmTnpVisible) {
		t.Fatalf("unexpected packed dwFlags: %#x", gotFlags)
	}
	if gotLeft := int32(binary.LittleEndian.Uint32(packed[4:8])); gotLeft != 10 {
		t.Fatalf("unexpected rcDestination.Left: %d", gotLeft)
	}
	if gotOpacity := packed[36]; gotOpacity != 200 {
		t.Fatalf("unexpected opacity byte: %d", gotOpacity)
	}
	if gotVisible := binary.LittleEndian.Uint32(packed[37:41]); gotVisible != 1 {
		t.Fatalf("unexpected fVisible: %d", gotVisible)
	}
	if gotClientOnly := binary.LittleEndian.Uint32(packed[41:45]); gotClientOnly != 0 {
		t.Fatalf("unexpected fSourceClientAreaOnly: %d", gotClientOnly)
	}
}
