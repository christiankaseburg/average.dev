package config

import (
	"os"
	"path/filepath"
	"testing"

	"average.dev/apps/pip-desktop/internal/pip"
)

func TestStoreDefaultsAndPersistence(t *testing.T) {
	t.Parallel()

	dir := filepath.Join(t.TempDir(), "nested")
	path := filepath.Join(dir, "settings.json")
	store, err := NewStore(path)
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}

	got := store.Get()
	want := DefaultSettings()
	if got != want {
		t.Fatalf("expected defaults %+v, got %+v", want, got)
	}

	newOpacity := 0.42
	clickThrough := true
	startAtStartup := true
	corner := pip.CornerBottomLeft
	updated, err := store.ApplyPatch(pip.SettingsPatch{
		Opacity:        &newOpacity,
		ClickThrough:   &clickThrough,
		DefaultCorner:  &corner,
		StartAtStartup: &startAtStartup,
	})
	if err != nil {
		t.Fatalf("ApplyPatch failed: %v", err)
	}
	if updated.Opacity != 0.42 || !updated.ClickThrough || updated.DefaultCorner != pip.CornerBottomLeft || !updated.StartAtStartup {
		t.Fatalf("unexpected updated settings: %+v", updated)
	}

	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("ReadDir failed: %v", err)
	}
	if len(entries) != 1 || entries[0].Name() != "settings.json" {
		t.Fatalf("expected only atomic settings.json in config dir, got %v", entries)
	}

	reloaded, err := NewStore(path)
	if err != nil {
		t.Fatalf("reload failed: %v", err)
	}
	if reloaded.Get() != updated {
		t.Fatalf("expected persisted %+v, got %+v", updated, reloaded.Get())
	}
}

func TestNormalizeSettingsClampsOutOfRangeValues(t *testing.T) {
	t.Parallel()

	normalized := NormalizeSettings(pip.PipSettings{
		Opacity:            0.01,
		SnapMarginPx:       -5,
		SnapThresholdPx:    999,
		DefaultWidthPx:     40,
		DefaultCorner:      "invalid-corner",
		ClickThroughHotkey: "",
	})

	if normalized.Opacity != minOpacity {
		t.Fatalf("expected opacity %v, got %v", minOpacity, normalized.Opacity)
	}
	if normalized.SnapMarginPx != minSnapMargin {
		t.Fatalf("expected margin %d, got %d", minSnapMargin, normalized.SnapMarginPx)
	}
	if normalized.SnapThresholdPx != maxThreshold {
		t.Fatalf("expected threshold %d, got %d", maxThreshold, normalized.SnapThresholdPx)
	}
	if normalized.DefaultWidthPx != minCardWidth {
		t.Fatalf("expected width %d, got %d", minCardWidth, normalized.DefaultWidthPx)
	}
	if normalized.DefaultCorner != pip.CornerTopRight {
		t.Fatalf("expected fallback corner %q, got %q", pip.CornerTopRight, normalized.DefaultCorner)
	}
	if normalized.ClickThroughHotkey != defaultHotkey {
		t.Fatalf("expected default hotkey %q, got %q", defaultHotkey, normalized.ClickThroughHotkey)
	}
}

func TestStoreMigratesLegacyClientAreaOnlyField(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	path := filepath.Join(dir, "settings.json")
	legacyJSON := `{"opacity":0.8,"clientAreaOnly":false}`
	if err := os.WriteFile(path, []byte(legacyJSON), 0o600); err != nil {
		t.Fatalf("write legacy settings failed: %v", err)
	}

	store, err := NewStore(path)
	if err != nil {
		t.Fatalf("NewStore failed: %v", err)
	}
	if store.Get().ExcludeTitlebar {
		t.Fatal("expected legacy clientAreaOnly=false to migrate to ExcludeTitlebar=false")
	}
}
