package win32

import (
	"fmt"
	"strings"
)

// Win32 RegisterHotKey modifier flags.
const (
	ModAlt      uint32 = 0x0001
	ModControl  uint32 = 0x0002
	ModShift    uint32 = 0x0004
	ModWin      uint32 = 0x0008
	ModNoRepeat uint32 = 0x4000
)

// ParseHotkey converts a chord string like "Alt+Shift+T" into Win32 modifiers and VK code.
func ParseHotkey(spec string) (uint32, uint32, error) {
	trimmed := strings.TrimSpace(spec)
	if trimmed == "" {
		return 0, 0, fmt.Errorf("empty hotkey specification")
	}

	parts := strings.Split(trimmed, "+")
	modifiers := ModNoRepeat
	var keyToken string

	for _, raw := range parts {
		token := strings.TrimSpace(raw)
		if token == "" {
			return 0, 0, fmt.Errorf("invalid hotkey token in %q", spec)
		}
		if mod, ok := parseModifier(token); ok {
			modifiers |= mod
			continue
		}
		if keyToken != "" {
			return 0, 0, fmt.Errorf("multiple key codes in %q", spec)
		}
		keyToken = token
	}

	if modifiers == ModNoRepeat {
		return 0, 0, fmt.Errorf("hotkey %q requires at least one modifier", spec)
	}
	vk, err := parseVirtualKey(keyToken)
	if err != nil {
		return 0, 0, err
	}
	return modifiers, vk, nil
}

func parseModifier(token string) (uint32, bool) {
	switch strings.ToLower(token) {
	case "alt":
		return ModAlt, true
	case "ctrl", "control":
		return ModControl, true
	case "shift":
		return ModShift, true
	case "win", "super":
		return ModWin, true
	default:
		return 0, false
	}
}

func parseVirtualKey(token string) (uint32, error) {
	upper := strings.ToUpper(token)
	if len(upper) == 1 {
		ch := upper[0]
		if (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') {
			return uint32(ch), nil
		}
	}
	if strings.HasPrefix(upper, "F") && len(upper) >= 2 && len(upper) <= 3 {
		var num int
		if _, err := fmt.Sscanf(upper, "F%d", &num); err == nil && num >= 1 && num <= 12 {
			return uint32(0x70 + num - 1), nil
		}
	}
	return 0, fmt.Errorf("unsupported hotkey key %q", token)
}
