package overlay

import "testing"

func TestParseHotkey(t *testing.T) {
	t.Parallel()

	chord, err := ParseHotkey("Alt+Shift+T")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if chord.Modifiers != (ModAlt|ModShift) || chord.Key != "T" {
		t.Fatalf("unexpected chord: %+v", chord)
	}
	if got := chord.WailsAccelerator(); got != "alt+shift+t" {
		t.Fatalf("unexpected WailsAccelerator: %q", got)
	}

	chordF, err := ParseHotkey("Ctrl+Option+F9")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if chordF.Modifiers != (ModControl|ModAlt) || chordF.Key != "F9" {
		t.Fatalf("unexpected F9 chord: %+v", chordF)
	}
	if got := chordF.WailsAccelerator(); got != "ctrl+alt+f9" {
		t.Fatalf("unexpected WailsAccelerator for F9: %q", got)
	}

	for _, invalid := range []string{"", "T", "Alt++T", "Alt+Ctrl+A+B", "Alt+UnknownKey"} {
		if _, err := ParseHotkey(invalid); err == nil {
			t.Fatalf("expected error for invalid hotkey %q", invalid)
		}
	}
}
