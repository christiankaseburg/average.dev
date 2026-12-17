package overlay

import (
	"fmt"
	"strings"
)

// ModifierMask represents platform-neutral hotkey modifiers.
type ModifierMask uint8

const (
	ModAlt ModifierMask = 1 << iota
	ModControl
	ModShift
	ModSuper
)

// HotkeyChord holds a parsed global shortcut combination.
type HotkeyChord struct {
	Modifiers ModifierMask
	Key       string
}

// WailsAccelerator formats the chord in Wails GlobalShortcut accelerator syntax.
func (c HotkeyChord) WailsAccelerator() string {
	var parts []string
	if c.Modifiers&ModControl != 0 {
		parts = append(parts, "ctrl")
	}
	if c.Modifiers&ModAlt != 0 {
		parts = append(parts, "alt")
	}
	if c.Modifiers&ModShift != 0 {
		parts = append(parts, "shift")
	}
	if c.Modifiers&ModSuper != 0 {
		parts = append(parts, "super")
	}
	parts = append(parts, strings.ToLower(c.Key))
	return strings.Join(parts, "+")
}

// ParseHotkey converts a chord string like "Alt+Shift+T" into a platform-neutral HotkeyChord.
func ParseHotkey(spec string) (HotkeyChord, error) {
	trimmed := strings.TrimSpace(spec)
	if trimmed == "" {
		return HotkeyChord{}, fmt.Errorf("empty hotkey specification")
	}

	parts := strings.Split(trimmed, "+")
	var modifiers ModifierMask
	var keyToken string

	for _, raw := range parts {
		token := strings.TrimSpace(raw)
		if token == "" {
			return HotkeyChord{}, fmt.Errorf("invalid hotkey token in %q", spec)
		}
		if mod, ok := parseModifier(token); ok {
			modifiers |= mod
			continue
		}
		if keyToken != "" {
			return HotkeyChord{}, fmt.Errorf("multiple key codes in %q", spec)
		}
		keyToken = token
	}

	if modifiers == 0 {
		return HotkeyChord{}, fmt.Errorf("hotkey %q requires at least one modifier", spec)
	}
	key, err := normalizeHotkeyKey(keyToken)
	if err != nil {
		return HotkeyChord{}, err
	}
	return HotkeyChord{
		Modifiers: modifiers,
		Key:       key,
	}, nil
}

func parseModifier(token string) (ModifierMask, bool) {
	switch strings.ToLower(token) {
	case "alt", "option", "opt":
		return ModAlt, true
	case "ctrl", "control":
		return ModControl, true
	case "shift":
		return ModShift, true
	case "win", "super", "cmd", "command", "meta":
		return ModSuper, true
	default:
		return 0, false
	}
}

func normalizeHotkeyKey(token string) (string, error) {
	upper := strings.ToUpper(token)
	if len(upper) == 1 {
		ch := upper[0]
		if (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') {
			return upper, nil
		}
	}
	if strings.HasPrefix(upper, "F") && len(upper) >= 2 && len(upper) <= 3 {
		var num int
		if _, err := fmt.Sscanf(upper, "F%d", &num); err == nil && num >= 1 && num <= 12 {
			return upper, nil
		}
	}
	return "", fmt.Errorf("unsupported hotkey key %q", token)
}
