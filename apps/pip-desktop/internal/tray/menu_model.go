package tray

import (
	"fmt"
	"math"

	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	maxTrayApps    = 14
	maxTitleLength = 42
)

// CornerOption pairs a corner identifier with its tray menu label.
type CornerOption struct {
	ID    string
	Label string
}

// OpacityMenuPresets returns the preset opacity levels displayed in the tray menu.
func OpacityMenuPresets() []float64 {
	return []float64{0.25, 0.50, 0.75, 0.90, 1.0}
}

// CornerMenuOptions returns the snap corner options displayed in the tray menu.
func CornerMenuOptions() []CornerOption {
	return []CornerOption{
		{ID: pip.CornerTopLeft, Label: "Top-Left"},
		{ID: pip.CornerTopRight, Label: "Top-Right"},
		{ID: pip.CornerBottomLeft, Label: "Bottom-Left"},
		{ID: pip.CornerBottomRight, Label: "Bottom-Right"},
	}
}

// TruncateTitle bounds a window title to maxTitleLength runes for compact tray menus.
func TruncateTitle(title string) string {
	runes := []rune(title)
	if len(runes) <= maxTitleLength {
		return title
	}
	return string(runes[:maxTitleLength-3]) + "..."
}

// FormatStatusHeader formats the disabled status line at the top of the tray menu.
func FormatStatusHeader(state pip.PipState) string {
	switch len(state.PinnedCards) {
	case 0:
		return "Picture-in-Picture: Idle (No Window Pinned)"
	case 1:
		return "Pinned: " + TruncateTitle(state.PinnedCards[0].TargetWindow.Title)
	default:
		return fmt.Sprintf("Pinned: %d Windows", len(state.PinnedCards))
	}
}

// FormatWindowMenuLabel formats a window entry inside the "Select Application" submenu.
func FormatWindowMenuLabel(win pip.WindowInfo) string {
	return fmt.Sprintf("%s (%s)", TruncateTitle(win.Title), win.ProcessName)
}

// SelectVisibleWindows returns up to maxTrayApps windows for the tray submenu.
func SelectVisibleWindows(windows []pip.WindowInfo) []pip.WindowInfo {
	if len(windows) <= maxTrayApps {
		return windows
	}
	return windows[:maxTrayApps]
}

// IsOpacitySelected reports whether current opacity matches preset within menu tolerance.
func IsOpacitySelected(current, preset float64) bool {
	return math.Abs(current-preset) < 0.05
}
