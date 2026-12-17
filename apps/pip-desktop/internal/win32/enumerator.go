package win32

const minSelectableWindowPx = 40

// WindowFilterInput holds attributes used to decide if a top-level HWND is selectable.
type WindowFilterInput struct {
	IsVisible    bool
	Title        string
	Cloaked      uint32
	IsToolWindow bool
	IsAppWindow  bool
	PID          uint32
	SelfPID      uint32
	Width        int
	Height       int
}

// ShouldIncludeWindow implements Alt+Tab style filtering for user desktop applications.
func ShouldIncludeWindow(in WindowFilterInput) bool {
	if !in.IsVisible || in.Title == "" || in.Cloaked != 0 {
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
