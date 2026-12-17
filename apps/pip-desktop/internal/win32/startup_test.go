package win32

import "testing"

func TestFormatStartupCommand(t *testing.T) {
	t.Parallel()

	got := FormatStartupCommand(`C:\Program Files\PeekBox\pip-desktop.exe`)
	want := `"C:\Program Files\PeekBox\pip-desktop.exe"`
	if got != want {
		t.Fatalf("expected %q, got %q", want, got)
	}
}
