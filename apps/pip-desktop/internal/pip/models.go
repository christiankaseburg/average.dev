package pip

// Corner identifier constants for overlay card placement and snapping.
const (
	CornerNone        = "none"
	CornerTopLeft     = "top-left"
	CornerTopRight    = "top-right"
	CornerBottomLeft  = "bottom-left"
	CornerBottomRight = "bottom-right"
)

// EventStateChanged is emitted on the Wails event bus whenever Picture-in-Picture state updates.
const EventStateChanged = "pip:state-changed"

// WindowInfo describes a selectable top-level desktop window.
type WindowInfo struct {
	WindowID       uint64 `json:"windowId"`
	Title          string `json:"title"`
	ProcessName    string `json:"processName"`
	ExecutablePath string `json:"executablePath"`
	IconDataURL    string `json:"iconDataUrl"`
	Width          int    `json:"width"`
	Height         int    `json:"height"`
	IsMinimized    bool   `json:"isMinimized"`
}

// OverlayRect represents screen coordinates of the floating Picture-in-Picture card in virtual screen coordinates.
type OverlayRect struct {
	X      int `json:"x"`
	Y      int `json:"y"`
	Width  int `json:"width"`
	Height int `json:"height"`
}

// MonitorInfo describes a connected desktop display in virtual screen coordinates.
type MonitorInfo struct {
	DeviceName string      `json:"deviceName"`
	Bounds     OverlayRect `json:"bounds"`
	WorkArea   OverlayRect `json:"workArea"`
	IsPrimary  bool        `json:"isPrimary"`
}

// PipSettings stores persistent user preferences for the floating Picture-in-Picture card.
type PipSettings struct {
	Opacity            float64 `json:"opacity"`
	ClickThrough       bool    `json:"clickThrough"`
	LockAspectRatio    bool    `json:"lockAspectRatio"`
	ExcludeTitlebar    bool    `json:"excludeTitlebar"`
	SnapEnabled        bool    `json:"snapEnabled"`
	SnapMarginPx       int     `json:"snapMarginPx"`
	SnapThresholdPx    int     `json:"snapThresholdPx"`
	DefaultWidthPx     int     `json:"defaultWidthPx"`
	DefaultCorner      string  `json:"defaultCorner"`
	ClickThroughHotkey string  `json:"clickThroughHotkey"`
	StartAtStartup     bool    `json:"startAtStartup"`
}

// SettingsPatch carries optional partial updates to PipSettings.
type SettingsPatch struct {
	Opacity            *float64 `json:"opacity,omitempty"`
	ClickThrough       *bool    `json:"clickThrough,omitempty"`
	LockAspectRatio    *bool    `json:"lockAspectRatio,omitempty"`
	ExcludeTitlebar    *bool    `json:"excludeTitlebar,omitempty"`
	SnapEnabled        *bool    `json:"snapEnabled,omitempty"`
	SnapMarginPx       *int     `json:"snapMarginPx,omitempty"`
	SnapThresholdPx    *int     `json:"snapThresholdPx,omitempty"`
	DefaultWidthPx     *int     `json:"defaultWidthPx,omitempty"`
	DefaultCorner      *string  `json:"defaultCorner,omitempty"`
	ClickThroughHotkey *string  `json:"clickThroughHotkey,omitempty"`
	StartAtStartup     *bool    `json:"startAtStartup,omitempty"`
}

// CropRegion defines a normalized (0.0-1.0) sub-rectangle of the source window to display.
type CropRegion struct {
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

// WindowPreview holds a captured still image of a target window for the crop editor.
type WindowPreview struct {
	WindowID uint64 `json:"windowId"`
	ImageURL string `json:"imageUrl"`
	Width    int    `json:"width"`
	Height   int    `json:"height"`
}

// PinnedCard represents a single active Picture-in-Picture overlay card.
type PinnedCard struct {
	ID           string      `json:"id"`
	TargetWindow WindowInfo  `json:"targetWindow"`
	CardVisible  bool        `json:"cardVisible"`
	ActiveCorner string      `json:"activeCorner"`
	CardRect     OverlayRect `json:"cardRect"`
	MonitorName  string      `json:"monitorName"`
	CropRegion   *CropRegion `json:"cropRegion"`
	SourceAspect float64     `json:"sourceAspect"`
}

// PipState represents the synchronized live state of all pinned Picture-in-Picture overlay cards.
type PipState struct {
	PinnedCards  []PinnedCard `json:"pinnedCards"`
	FocusedPinID string       `json:"focusedPinId"`
	Settings     PipSettings  `json:"settings"`
}

// CardSnapshot captures the live geometry and active monitor state of a single Picture-in-Picture card.
type CardSnapshot struct {
	ID             string
	TargetWindowID uint64
	CardVisible    bool
	ActiveCorner   string
	CardRect       OverlayRect
	MonitorName    string
	CropRegion     *CropRegion
	SourceAspect   float64
}

// OverlaySnapshot captures the live geometry and focus state across all Picture-in-Picture cards.
type OverlaySnapshot struct {
	Cards        []CardSnapshot
	FocusedPinID string
}

// RequirementStatus describes a single OS or runtime prerequisite evaluated at startup.
type RequirementStatus struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Required    string `json:"required"`
	Current     string `json:"current"`
	Satisfied   bool   `json:"satisfied"`
	Blocking    bool   `json:"blocking"`
	ActionLabel string `json:"actionLabel,omitempty"`
}

// PlatformInfo describes host OS capabilities, permissions, and startup requirement checks.
type PlatformInfo struct {
	OS                           string              `json:"os"`
	OSVersion                    string              `json:"osVersion"`
	IsSupported                  bool                `json:"isSupported"`
	SupportsTitlebarExclusion    bool                `json:"supportsTitlebarExclusion"`
	SupportsClickThrough         bool                `json:"supportsClickThrough"`
	SupportsGlobalHotkey         bool                `json:"supportsGlobalHotkey"`
	RequiresScreenCaptureConsent bool                `json:"requiresScreenCaptureConsent"`
	HasScreenCaptureConsent      bool                `json:"hasScreenCaptureConsent"`
	Requirements                 []RequirementStatus `json:"requirements"`
}
