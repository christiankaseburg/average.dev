package win32

import "testing"

func TestShouldIncludeWindow(t *testing.T) {
	t.Parallel()

	base := WindowFilterInput{
		IsVisible: true,
		Title:     "RuneLite - Player",
		Cloaked:   0,
		PID:       1234,
		SelfPID:   9999,
		Width:     1024,
		Height:    768,
	}

	if !ShouldIncludeWindow(base) {
		t.Fatal("expected normal visible window to be included")
	}

	cloaked := base
	cloaked.Cloaked = 1
	if ShouldIncludeWindow(cloaked) {
		t.Fatal("expected DWM-cloaked window to be excluded")
	}

	selfWin := base
	selfWin.PID = 9999
	if ShouldIncludeWindow(selfWin) {
		t.Fatal("expected own process window to be excluded")
	}

	toolWin := base
	toolWin.IsToolWindow = true
	if ShouldIncludeWindow(toolWin) {
		t.Fatal("expected pure tool window to be excluded")
	}

	toolWithApp := toolWin
	toolWithApp.IsAppWindow = true
	if !ShouldIncludeWindow(toolWithApp) {
		t.Fatal("expected tool window with WS_EX_APPWINDOW to be included")
	}

	tinyWin := base
	tinyWin.Width = 10
	if ShouldIncludeWindow(tinyWin) {
		t.Fatal("expected tiny helper window to be excluded")
	}
}
