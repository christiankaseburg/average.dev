package win32

import "testing"

func TestParseHotkey(t *testing.T) {
	t.Parallel()

	mod, vk, err := ParseHotkey("Alt+Shift+T")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if mod != (ModAlt|ModShift|ModNoRepeat) || vk != uint32('T') {
		t.Fatalf("unexpected hotkey mod=%#x vk=%#x", mod, vk)
	}

	modF, vkF, err := ParseHotkey("Ctrl+Alt+F9")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if modF != (ModControl|ModAlt|ModNoRepeat) || vkF != 0x78 {
		t.Fatalf("unexpected F9 hotkey mod=%#x vk=%#x", modF, vkF)
	}

	for _, invalid := range []string{"", "T", "Alt++T", "Alt+Ctrl+A+B", "Alt+UnknownKey"} {
		if _, _, err := ParseHotkey(invalid); err == nil {
			t.Fatalf("expected error for invalid hotkey %q", invalid)
		}
	}
}
