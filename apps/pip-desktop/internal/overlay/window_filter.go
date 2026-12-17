package overlay

const minSelectableWindowPx = 40

// WindowFilterInput holds platform-neutral attributes used to decide if a top-level window is selectable.
type WindowFilterInput struct {
	IsVisible    bool
	Title        string
	IsHidden     bool
	IsToolWindow bool
	IsAppWindow  bool
	PID          uint32
	SelfPID      uint32
	Width        int
	Height       int
}

// ShouldIncludeWindow implements standard app-switcher filtering for user desktop applications.
func ShouldIncludeWindow(in WindowFilterInput) bool {
	if !in.IsVisible || in.Title == "" || in.IsHidden {
		return false
	}
	if in.SelfPID != 0 && in.PID == in.SelfPID {
		return false
	}
	if in.IsToolWindow && !in.IsAppWindow {
		return false
	}
	if in.Width < minSelectableWindowPx || in.Height < minSelectableWindowPx {
		return false
	}
	return true
}
