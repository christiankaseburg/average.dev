package config

import (
	"cmp"

	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	minOpacity     = 0.15
	maxOpacity     = 1.0
	defaultOpacity = 0.75
	minSnapMargin  = 0
	maxSnapMargin  = 128
	defaultMargin  = 16
	minThreshold   = 8
	maxThreshold   = 120
	defaultThresh  = 36
	minCardWidth   = 160
	maxCardWidth   = 1600
	defaultCardW   = 380
	defaultHotkey  = "Alt+Shift+T"
)

// DefaultSettings returns the out-of-the-box Picture-in-Picture configuration.
func DefaultSettings() pip.PipSettings {
	return pip.PipSettings{
		Opacity:            defaultOpacity,
		ClickThrough:       false,
		LockAspectRatio:    true,
		ExcludeTitlebar:    true,
		SnapEnabled:        true,
		SnapMarginPx:       defaultMargin,
		SnapThresholdPx:    defaultThresh,
		DefaultWidthPx:     defaultCardW,
		DefaultCorner:      pip.CornerTopRight,
		ClickThroughHotkey: defaultHotkey,
		StartAtStartup:     false,
	}
}

// NormalizeSettings clamps numeric settings and validates enum values.
func NormalizeSettings(input pip.PipSettings) pip.PipSettings {
	out := input
	out.Opacity = clamp(out.Opacity, minOpacity, maxOpacity)
	out.SnapMarginPx = clamp(out.SnapMarginPx, minSnapMargin, maxSnapMargin)
	out.SnapThresholdPx = clamp(out.SnapThresholdPx, minThreshold, maxThreshold)
	out.DefaultWidthPx = clamp(out.DefaultWidthPx, minCardWidth, maxCardWidth)
	if !pip.IsPlacementCorner(out.DefaultCorner) {
		out.DefaultCorner = pip.CornerTopRight
	}
	if out.ClickThroughHotkey == "" {
		out.ClickThroughHotkey = defaultHotkey
	}
	return out
}

func mergeSettings(base pip.PipSettings, patch pip.SettingsPatch) pip.PipSettings {
	out := base
	if patch.Opacity != nil {
		out.Opacity = *patch.Opacity
	}
	if patch.ClickThrough != nil {
		out.ClickThrough = *patch.ClickThrough
	}
	if patch.LockAspectRatio != nil {
		out.LockAspectRatio = *patch.LockAspectRatio
	}
	if patch.ExcludeTitlebar != nil {
		out.ExcludeTitlebar = *patch.ExcludeTitlebar
	}
	if patch.SnapEnabled != nil {
		out.SnapEnabled = *patch.SnapEnabled
	}
	if patch.SnapMarginPx != nil {
		out.SnapMarginPx = *patch.SnapMarginPx
	}
	if patch.SnapThresholdPx != nil {
		out.SnapThresholdPx = *patch.SnapThresholdPx
	}
	if patch.DefaultWidthPx != nil {
		out.DefaultWidthPx = *patch.DefaultWidthPx
	}
	if patch.DefaultCorner != nil {
		out.DefaultCorner = *patch.DefaultCorner
	}
	if patch.ClickThroughHotkey != nil {
		out.ClickThroughHotkey = *patch.ClickThroughHotkey
	}
	if patch.StartAtStartup != nil {
		out.StartAtStartup = *patch.StartAtStartup
	}
	return out
}

func clamp[T cmp.Ordered](v, minVal, maxVal T) T {
	return min(max(v, minVal), maxVal)
}
