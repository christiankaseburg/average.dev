package platform

import (
	"errors"
	"testing"
)

type fakeAutostart struct {
	enabled bool
	err     error
}

func (f *fakeAutostart) IsEnabled() (bool, error) { return f.enabled, f.err }
func (f *fakeAutostart) Enable() error {
	if f.err != nil {
		return f.err
	}
	f.enabled = true
	return nil
}
func (f *fakeAutostart) Disable() error {
	if f.err != nil {
		return f.err
	}
	f.enabled = false
	return nil
}

type fakeShortcuts struct {
	registered   map[string]func()
	registerErr  error
	unregHistory []string
}

func (f *fakeShortcuts) Register(accel string, cb func()) error {
	if f.registerErr != nil {
		return f.registerErr
	}
	f.registered[accel] = cb
	return nil
}

func (f *fakeShortcuts) Unregister(accel string) error {
	delete(f.registered, accel)
	f.unregHistory = append(f.unregHistory, accel)
	return nil
}

func TestWailsStartupManager(t *testing.T) {
	t.Parallel()

	fake := &fakeAutostart{}
	mgr := &WailsStartupManager{autostart: fake}
	if err := mgr.SetEnabled(true); err != nil {
		t.Fatalf("SetEnabled(true) failed: %v", err)
	}
	if ok, err := mgr.IsEnabled(); err != nil || !ok {
		t.Fatalf("expected enabled=true, got ok=%v err=%v", ok, err)
	}
	if err := mgr.SetEnabled(false); err != nil {
		t.Fatalf("SetEnabled(false) failed: %v", err)
	}
	if ok, _ := mgr.IsEnabled(); ok {
		t.Fatal("expected enabled=false after disable")
	}

	fake.err = errors.New("denied")
	if err := mgr.SetEnabled(true); err == nil {
		t.Fatal("expected error when autostart fails")
	}
}

func TestWailsHotkeyManagerSyncAndClose(t *testing.T) {
	t.Parallel()

	fake := &fakeShortcuts{registered: make(map[string]func())}
	mgr := &WailsHotkeyManager{shortcuts: fake}

	called := false
	if err := mgr.Sync("Alt+Shift+T", func() { called = true }); err != nil {
		t.Fatalf("Sync failed: %v", err)
	}
	if fake.registered["alt+shift+t"] == nil {
		t.Fatal("expected alt+shift+t to be registered")
	}
	fake.registered["alt+shift+t"]()
	if !called {
		t.Fatal("expected callback invocation")
	}

	if err := mgr.Sync("Ctrl+Shift+L", func() {}); err != nil {
		t.Fatalf("re-Sync failed: %v", err)
	}
	if len(fake.unregHistory) != 1 || fake.unregHistory[0] != "alt+shift+t" {
		t.Fatalf("expected previous shortcut unregistered, got %v", fake.unregHistory)
	}
	if fake.registered["ctrl+shift+l"] == nil {
		t.Fatal("expected ctrl+shift+l to be registered")
	}

	if err := mgr.Sync("Invalid", func() {}); err == nil {
		t.Fatal("expected parse error for invalid hotkey")
	}
	if err := mgr.Close(); err != nil {
		t.Fatalf("Close failed: %v", err)
	}
	if len(fake.registered) != 0 {
		t.Fatalf("expected all shortcuts unregistered on Close, got %v", fake.registered)
	}
}
