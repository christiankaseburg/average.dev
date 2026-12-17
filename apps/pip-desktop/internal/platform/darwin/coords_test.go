//go:build darwin

package darwin

import (
	"testing"

	"average.dev/apps/pip-desktop/internal/overlay"
)

func TestAppKitCoordinateRoundTrip(t *testing.T) {
	t.Parallel()

	const primaryH = 1080.0

	// Primary display work area with 25px menu bar at top and 60px dock at bottom.
	workTopLeft := AppKitRectToTopLeft(0, 60, 1920, 995, primaryH)
	want := overlay.Rect{Left: 0, Top: 25, Right: 1920, Bottom: 1020}
	if workTopLeft != want {
		t.Fatalf("AppKitRectToTopLeft = %+v, want %+v", workTopLeft, want)
	}

	ax, ay, aw, ah := TopLeftRectToAppKit(workTopLeft, primaryH)
	if ax != 0 || ay != 60 || aw != 1920 || ah != 995 {
		t.Fatalf("TopLeftRectToAppKit = (%v,%v,%v,%v), want (0,60,1920,995)", ax, ay, aw, ah)
	}

	// Secondary monitor positioned above the primary monitor.
	aboveTopLeft := AppKitRectToTopLeft(0, 1080, 1440, 900, primaryH)
	wantAbove := overlay.Rect{Left: 0, Top: -900, Right: 1440, Bottom: 0}
	if aboveTopLeft != wantAbove {
		t.Fatalf("above-monitor AppKitRectToTopLeft = %+v, want %+v", aboveTopLeft, wantAbove)
	}
}
