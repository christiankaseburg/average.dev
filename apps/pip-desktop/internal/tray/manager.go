package tray

import (
	"fmt"
	"log"
	"math"
	"runtime"
	"sync"
	"time"

	"average.dev/apps/pip-desktop/internal/pip"
	"github.com/wailsapp/wails/v3/pkg/application"
)

const syncDebounce = 120 * time.Millisecond

// PipController defines the Picture-in-Picture service operations invoked from the system tray menu.
type PipController interface {
	GetState() pip.PipState
	ListWindows() ([]pip.WindowInfo, error)
	CreatePin(windowID uint64) (pip.PipState, error)
	DeletePin(pinID string) (pip.PipState, error)
	ClearSelection() (pip.PipState, error)
	SetCardVisible(pinID string, visible bool) (pip.PipState, error)
	SetOpacity(opacity float64) (pip.PipState, error)
	ToggleClickThrough() (pip.PipState, error)
	SnapToCorner(pinID string, corner string) (pip.PipState, error)
	ClearCropRegion(pinID string) (pip.PipState, error)
}

// Manager owns the OS system tray / menu bar icon and dynamic menu.
type Manager struct {
	mu          sync.Mutex
	app         *application.App
	tray        *application.SystemTray
	window      application.Window
	service     PipController
	onQuit      func()
	latestState pip.PipState
	hasState    bool
	syncCh      chan struct{}
	stopCh      chan struct{}
	doneCh      chan struct{}
	closeOnce   sync.Once
}

// NewManager configures the system tray / menu bar icon, dashboard toggle, and menu.
func NewManager(
	app *application.App,
	dashWindow application.Window,
	service PipController,
	iconBytes []byte,
) *Manager {
	trayIcon := app.SystemTray.New()
	if len(iconBytes) > 0 {
		if runtime.GOOS == "darwin" {
			trayIcon.SetTemplateIcon(iconBytes)
		} else {
			trayIcon.SetIcon(iconBytes)
		}
	}
	trayIcon.SetTooltip("PeekBox")

	initialState := service.GetState()
	mgr := &Manager{
		app:         app,
		tray:        trayIcon,
		window:      dashWindow,
		service:     service,
		latestState: initialState,
		hasState:    true,
		syncCh:      make(chan struct{}, 1),
		stopCh:      make(chan struct{}),
		doneCh:      make(chan struct{}),
	}

	// Install the initial menu immediately without blocking on ListWindows so the
	// menu always exists before the UI event loop starts.
	if initialMenu := mgr.buildMenu(initialState, nil); initialMenu != nil {
		trayIcon.SetMenu(initialMenu)
	}

	trayIcon.OnMouseEnter(func() {
		mgr.Sync(service.GetState())
	})
	if runtime.GOOS != "darwin" {
		trayIcon.OnClick(func() {
			mgr.toggleDashboard()
		})
		trayIcon.OnRightClick(func() {
			// Open the current menu synchronously without OS window enumeration delays,
			// then queue an async refresh for subsequent opens.
			trayIcon.OpenMenu()
			mgr.Sync(service.GetState())
		})
	}

	go mgr.syncLoop()
	mgr.Sync(initialState)
	return mgr
}

// SetOnQuit overrides the handler invoked when the user chooses Quit/Exit from the tray menu.
func (m *Manager) SetOnQuit(fn func()) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.onQuit = fn
}

// Sync queues a non-blocking menu rebuild with state. Rapid updates are coalesced in background.
func (m *Manager) Sync(state pip.PipState) {
	m.mu.Lock()
	m.latestState = state
	m.hasState = true
	m.mu.Unlock()

	select {
	case m.syncCh <- struct{}{}:
	default:
	}
}

// Close stops the background menu refresh worker and waits for it to exit.
func (m *Manager) Close() {
	m.closeOnce.Do(func() {
		close(m.stopCh)
	})
	<-m.doneCh
}

func (m *Manager) syncLoop() {
	defer close(m.doneCh)

	for {
		select {
		case <-m.stopCh:
			return
		case <-m.syncCh:
			if !m.waitDebounce() {
				return
			}
			m.drainPendingSignals()
			m.refreshOnce()
		}
	}
}

func (m *Manager) waitDebounce() bool {
	timer := time.NewTimer(syncDebounce)
	defer timer.Stop()

	select {
	case <-m.stopCh:
		return false
	case <-timer.C:
		return true
	}
}

func (m *Manager) drainPendingSignals() {
	for {
		select {
		case <-m.syncCh:
		default:
			return
		}
	}
}

func (m *Manager) refreshOnce() {
	m.mu.Lock()
	state := m.latestState
	hasState := m.hasState
	m.mu.Unlock()
	if !hasState {
		state = m.service.GetState()
	}

	windowsList, err := m.service.ListWindows()
	if err != nil {
		log.Printf("tray: list windows warning: %v", err)
	}

	select {
	case <-m.stopCh:
		return
	default:
	}

	menu := m.buildMenu(state, windowsList)
	if menu != nil && m.tray != nil {
		m.tray.SetMenu(menu)
	}
}

func (m *Manager) toggleDashboard() {
	if m.window == nil {
		return
	}
	if m.window.IsVisible() {
		m.window.Hide()
		return
	}
	m.window.Show()
	m.window.Focus()
}

func (m *Manager) showDashboard() {
	if m.window == nil {
		return
	}
	m.window.Show()
	m.window.Focus()
}

func (m *Manager) runAction(label string, fn func() error) {
	go func() {
		if err := fn(); err != nil {
			log.Printf("tray action %s failed: %v", label, err)
		}
	}()
}

func (m *Manager) buildMenu(state pip.PipState, windowsList []pip.WindowInfo) *application.Menu {
	menu := m.app.NewMenu()
	m.addHeaderItem(menu, state)
	menu.AddSeparator()

	m.addAppsSubmenu(menu, windowsList)
	m.addClickThroughItem(menu, state)
	m.addOpacitySubmenu(menu, state.Settings.Opacity)
	m.addCornerSubmenu(menu, state)
	menu.AddSeparator()

	if len(state.PinnedCards) > 0 {
		m.addActiveCardActions(menu, state)
		menu.AddSeparator()
	}

	menu.Add("Open Dashboard...").OnClick(func(_ *application.Context) {
		m.showDashboard()
	})
	menu.Add(quitMenuLabel()).OnClick(func(_ *application.Context) {
		m.mu.Lock()
		quitFn := m.onQuit
		m.mu.Unlock()
		if quitFn != nil {
			quitFn()
			return
		}
		m.app.Quit()
	})
	return menu
}

func quitMenuLabel() string {
	if runtime.GOOS == "darwin" {
		return "Quit"
	}
	return "Exit"
}

func (m *Manager) addHeaderItem(menu *application.Menu, state pip.PipState) {
	header := menu.Add(FormatStatusHeader(state))
	header.SetEnabled(false)
}

func (m *Manager) addAppsSubmenu(menu *application.Menu, windowsList []pip.WindowInfo) {
	appsMenu := menu.AddSubmenu("Create Pin")
	visibleWindows := SelectVisibleWindows(windowsList)
	if len(visibleWindows) == 0 {
		empty := appsMenu.Add("No open windows found")
		empty.SetEnabled(false)
		return
	}

	for _, winInfo := range visibleWindows {
		windowID := winInfo.WindowID
		appsMenu.Add(FormatWindowMenuLabel(winInfo)).OnClick(func(_ *application.Context) {
			m.runAction("create pin", func() error {
				_, err := m.service.CreatePin(windowID)
				return err
			})
		})
	}
}

func (m *Manager) addClickThroughItem(menu *application.Menu, state pip.PipState) {
	label := fmt.Sprintf("Click-Through (%s)", state.Settings.ClickThroughHotkey)
	menu.AddCheckbox(label, state.Settings.ClickThrough).OnClick(func(_ *application.Context) {
		m.runAction("toggle click-through", func() error {
			_, err := m.service.ToggleClickThrough()
			return err
		})
	})
}

func (m *Manager) addOpacitySubmenu(menu *application.Menu, current float64) {
	opacityMenu := menu.AddSubmenu("Opacity")
	for _, preset := range OpacityMenuPresets() {
		pct := int(math.Round(preset * 100))
		checked := IsOpacitySelected(current, preset)
		opacityMenu.AddRadio(fmt.Sprintf("%d%%", pct), checked).OnClick(func(_ *application.Context) {
			m.runAction("set opacity", func() error {
				_, err := m.service.SetOpacity(preset)
				return err
			})
		})
	}
}

func (m *Manager) addCornerSubmenu(menu *application.Menu, state pip.PipState) {
	cornerMenu := menu.AddSubmenu("Snap Corner")
	targetPinID, activeCorner := focusedCardTarget(state)
	for _, option := range CornerMenuOptions() {
		cornerID := option.ID
		checked := targetPinID != "" && activeCorner == cornerID
		item := cornerMenu.AddRadio(option.Label, checked)
		if targetPinID == "" {
			item.SetEnabled(false)
			continue
		}
		item.OnClick(func(_ *application.Context) {
			m.runAction("snap corner", func() error {
				_, err := m.service.SnapToCorner(targetPinID, cornerID)
				return err
			})
		})
	}
}

func focusedCardTarget(state pip.PipState) (string, string) {
	for _, card := range state.PinnedCards {
		if card.ID == state.FocusedPinID {
			return card.ID, card.ActiveCorner
		}
	}
	if len(state.PinnedCards) > 0 {
		first := state.PinnedCards[0]
		return first.ID, first.ActiveCorner
	}
	return "", pip.CornerNone
}

func (m *Manager) addActiveCardActions(menu *application.Menu, state pip.PipState) {
	anyVisible := false
	for _, card := range state.PinnedCards {
		if card.CardVisible {
			anyVisible = true
			break
		}
	}

	visLabel := "Show All Pins"
	nextVis := true
	if anyVisible {
		visLabel = "Hide All Pins"
		nextVis = false
	}

	cardsCopy := append([]pip.PinnedCard(nil), state.PinnedCards...)
	menu.Add(visLabel).OnClick(func(_ *application.Context) {
		m.runAction("set cards visibility", func() error {
			for _, card := range cardsCopy {
				if _, err := m.service.SetCardVisible(card.ID, nextVis); err != nil {
					return err
				}
			}
			return nil
		})
	})

	menu.Add("Delete All Pins").OnClick(func(_ *application.Context) {
		m.runAction("clear selection", func() error {
			_, err := m.service.ClearSelection()
			return err
		})
	})
}
