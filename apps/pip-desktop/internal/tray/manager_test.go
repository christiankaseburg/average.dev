package tray

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"average.dev/apps/pip-desktop/internal/pip"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type stubPipController struct {
	mu          sync.Mutex
	state       pip.PipState
	windows     []pip.WindowInfo
	listCalls   atomic.Int32
	listDelay   time.Duration
	firstListCh chan struct{}
	once        sync.Once
}

func (s *stubPipController) GetState() pip.PipState {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.state
}

func (s *stubPipController) ListWindows() ([]pip.WindowInfo, error) {
	if s.listDelay > 0 {
		time.Sleep(s.listDelay)
	}
	s.listCalls.Add(1)
	if s.firstListCh != nil {
		s.once.Do(func() { close(s.firstListCh) })
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]pip.WindowInfo(nil), s.windows...), nil
}

func (s *stubPipController) CreatePin(uint64) (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) DeletePin(string) (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) ClearSelection() (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) SetCardVisible(string, bool) (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) SetOpacity(float64) (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) ToggleClickThrough() (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) SnapToCorner(string, string) (pip.PipState, error) {
	return s.GetState(), nil
}
func (s *stubPipController) ClearCropRegion(string) (pip.PipState, error) {
	return s.GetState(), nil
}

func TestManagerBuildMenuAndNonBlockingSync(t *testing.T) {
	app := application.New(application.Options{Name: "PeekBoxTrayTest"})
	ctrl := &stubPipController{
		state: pip.PipState{
			Settings: pip.PipSettings{
				Opacity:            0.75,
				ClickThroughHotkey: "Alt+Shift+T",
			},
		},
		windows: []pip.WindowInfo{
			{WindowID: 101, Title: "RuneLite", ProcessName: "RuneLite.exe"},
		},
		firstListCh: make(chan struct{}),
	}

	mgr := NewManager(app, nil, ctrl, nil)
	defer mgr.Close()

	// Build idle menu directly and verify core options + quit/exit exist.
	idleMenu := mgr.buildMenu(ctrl.GetState(), ctrl.windows)
	for _, want := range []string{
		"Picture-in-Picture: Idle (No Window Pinned)",
		"Create Pin",
		"Click-Through (Alt+Shift+T)",
		"Opacity",
		"Snap Corner",
		"Open Dashboard...",
		quitMenuLabel(),
	} {
		if idleMenu.FindByLabel(want) == nil {
			t.Fatalf("expected tray menu item %q in idle menu", want)
		}
	}

	// Build active menu with pinned card and verify Hide/Delete actions are included alongside Exit.
	activeState := pip.PipState{
		FocusedPinID: "pin-1",
		PinnedCards: []pip.PinnedCard{
			{
				ID:           "pin-1",
				CardVisible:  true,
				ActiveCorner: pip.CornerTopRight,
				TargetWindow: pip.WindowInfo{WindowID: 101, Title: "RuneLite"},
			},
		},
		Settings: ctrl.state.Settings,
	}
	activeMenu := mgr.buildMenu(activeState, ctrl.windows)
	for _, want := range []string{"Hide All Pins", "Delete All Pins", "Open Dashboard...", quitMenuLabel()} {
		if activeMenu.FindByLabel(want) == nil {
			t.Fatalf("expected tray menu item %q in active menu", want)
		}
	}

	// Burst Sync calls must return immediately without blocking on ListWindows and coalesce.
	start := time.Now()
	for i := 0; i < 40; i++ {
		mgr.Sync(activeState)
	}
	if elapsed := time.Since(start); elapsed > 50*time.Millisecond {
		t.Fatalf("Sync burst blocked caller for %v", elapsed)
	}

	select {
	case <-ctrl.firstListCh:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for coalesced background ListWindows refresh")
	}

	if calls := ctrl.listCalls.Load(); calls < 1 || calls > 4 {
		t.Fatalf("expected coalesced ListWindows count between 1 and 4, got %d", calls)
	}
}
