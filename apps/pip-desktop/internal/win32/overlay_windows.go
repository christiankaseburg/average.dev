//go:build windows

package win32

import (
	"fmt"
	"runtime"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
	"unsafe"

	"average.dev/apps/pip-desktop/internal/pip"
	"golang.org/x/sys/windows"
)

const (
	overlayClassName = "PeekBoxOverlayWindow"
	wmAppDispatch    = 0x8001 // WM_APP + 1
	wmDestroy        = 0x0002
	wmSize           = 0x0005
	wmNCHitTest      = 0x0084
	wmTimer          = 0x0113
	wmSizing         = 0x0214
	wmMoving         = 0x0216
	wmExitSizeMove   = 0x0232
	wmDpiChanged     = 0x02E0
	wmHotKey         = 0x0312

	wsPopup         uintptr = 0x80000000
	wsExTopmost     uintptr = 0x00000008
	wsExTransparent uintptr = 0x00000020
	wsExLayered     uintptr = 0x00080000
	wsExNoActivate  uintptr = 0x08000000
	hwndTopmost     uintptr = ^uintptr(0)
	lwaAlpha        uintptr = 0x00000002

	swpNoSize       uintptr = 0x0001
	swpNoMove       uintptr = 0x0002
	swpNoZOrder     uintptr = 0x0004
	swpNoActivate   uintptr = 0x0010
	swpFrameChanged uintptr = 0x0020
	swpShowWindow   uintptr = 0x0040

	idcArrow        uintptr = 32512
	healthTimerID   uintptr = 1
	healthTimerMs   uintptr = 500
	hotkeyID        uintptr = 101
	baseBorderHitPx int32   = 8
	minResizeWidth  int32   = 160
)

type dispatchCmd struct {
	fn   func()
	done chan struct{}
}

type overlayCard struct {
	id           string
	hwnd         uintptr
	hThumb       uintptr
	targetHWND   uintptr
	cardVisible  bool
	activeCorner string
	sourceAspect float64
	cropRegion   *pip.CropRegion
}

var (
	overlayClassOnce sync.Once
	overlayClassErr  error
	overlayClassPtr  *uint16
	overlayHInstance uintptr
	overlayManagers  sync.Map // map[uintptr]*OverlayManager
	// Allocate a single Win32 WndProc callback thunk for the lifetime of the process.
	overlayWndProcPtr = syscall.NewCallback(overlayWndProcTrampoline)
)

func overlayWndProcTrampoline(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	if raw, ok := overlayManagers.Load(hwnd); ok {
		if mgr, valid := raw.(*OverlayManager); valid {
			return mgr.wndProc(hwnd, msg, wParam, lParam)
		}
	}
	ret, _, _ := procDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
	return ret
}

func ensureOverlayWindowClass() error {
	overlayClassOnce.Do(func() {
		hInst, _, _ := procGetModuleHandleW.Call(0)
		classPtr, err := windows.UTF16PtrFromString(overlayClassName)
		if err != nil {
			overlayClassErr = err
			return
		}
		cursor, _, _ := procLoadCursorW.Call(0, idcArrow)
		brush, _, _ := procCreateSolidBrush.Call(0x0014100D)

		wc := wndClassExW{
			cbSize:        uint32(unsafe.Sizeof(wndClassExW{})),
			lpfnWndProc:   overlayWndProcPtr,
			hInstance:     hInst,
			hCursor:       cursor,
			hbrBackground: brush,
			lpszClassName: classPtr,
		}

		atom, _, regErr := procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
		if atom == 0 {
			overlayClassErr = fmt.Errorf("RegisterClassExW failed: %w", regErr)
			return
		}

		overlayHInstance = hInst
		overlayClassPtr = classPtr
	})
	return overlayClassErr
}

// OverlayManager hosts multiple native Win32/DWM floating Picture-in-Picture cards on a dedicated OS thread.
type OverlayManager struct {
	mu                sync.RWMutex
	hostHwnd          atomic.Uintptr
	guideHwnd         uintptr
	uiGuideVisible    bool
	dragGuideActive   bool
	draggingCardHwnd  uintptr
	guideShown        bool
	lastGuideWorkArea Rect
	lastGuideMargin   int32
	cards             map[uintptr]*overlayCard
	byID              map[string]*overlayCard
	cardOrder         []string
	focusedPinID      string
	highlightedPinID  string
	nextPinSeq        uint64
	lastLiveEmit      time.Time
	healthTimerActive bool
	settings          pip.PipSettings
	registeredHK      bool
	activeHotkey      string
	cmdQueue          chan dispatchCmd
	readyCh           chan error
	closedCh          chan struct{}
	closeOnce         sync.Once
	stateListener     func(pip.OverlaySnapshot)
	hotkeyListener    func()
}

// NewOverlayManager starts the dedicated Win32 overlay message pump thread.
func NewOverlayManager(initial pip.PipSettings) (*OverlayManager, error) {
	mgr := &OverlayManager{
		cards:    make(map[uintptr]*overlayCard),
		byID:     make(map[string]*overlayCard),
		settings: initial,
		cmdQueue: make(chan dispatchCmd, 64),
		readyCh:  make(chan error, 1),
		closedCh: make(chan struct{}),
	}
	go mgr.runThread()
	if err := <-mgr.readyCh; err != nil {
		return nil, err
	}
	return mgr, nil
}

// SetStateListener registers a callback invoked when drag/snap/close mutates card state.
func (m *OverlayManager) SetStateListener(fn func(pip.OverlaySnapshot)) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.stateListener = fn
}

// SetHotkeyListener registers a callback invoked when the global click-through hotkey triggers.
func (m *OverlayManager) SetHotkeyListener(fn func()) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.hotkeyListener = fn
}

// CreatePin registers targetHWND with DwmRegisterThumbnail on a new Picture-in-Picture card.
func (m *OverlayManager) CreatePin(targetHWND uint64, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	var opErr error
	err := m.dispatchSync(func() {
		opErr = m.createPinOnThread(uintptr(targetHWND), settings)
		snap = m.snapshotLocked()
	})
	if err != nil {
		return pip.OverlaySnapshot{}, err
	}
	return snap, opErr
}

// DeletePin unregisters the DWM thumbnail and destroys the Picture-in-Picture card identified by pinID.
func (m *OverlayManager) DeletePin(pinID string) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.deletePinOnThread(pinID)
		snap = m.snapshotLocked()
	})
	return snap, err
}

// FocusPin sets the active focused card (or clears focus when empty) and syncs red border highlights.
func (m *OverlayManager) FocusPin(pinID string) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.focusPinOnThread(pinID)
		snap = m.snapshotLocked()
	})
	return snap, err
}

// SetHighlightedPin temporarily highlights pinID's native border red while pressed in the UI.
func (m *OverlayManager) SetHighlightedPin(pinID string) error {
	return m.dispatchSync(func() {
		m.setHighlightedPinOnThread(pinID)
	})
}

// DetachAll unregisters all DWM thumbnails and destroys all active Picture-in-Picture cards.
func (m *OverlayManager) DetachAll() (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.detachAllOnThread()
		snap = m.snapshotLocked()
	})
	return snap, err
}

// SetCardVisible shows or hides the Picture-in-Picture card identified by pinID.
func (m *OverlayManager) SetCardVisible(pinID string, visible bool) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		if card := m.byID[pinID]; card != nil {
			m.setCardVisibleOnThread(card, visible)
		}
		snap = m.snapshotLocked()
	})
	return snap, err
}

// ApplySettings updates opacity, click-through, client-area trimming, and global hotkey across all cards.
func (m *OverlayManager) ApplySettings(settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.applySettingsOnThread(settings)
		snap = m.snapshotLocked()
	})
	return snap, err
}

// SnapToCorner moves the Picture-in-Picture card identified by pinID to the specified corner of its current monitor.
func (m *OverlayManager) SnapToCorner(pinID string, corner string, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.settings = settings
		if card := m.byID[pinID]; card != nil {
			m.snapToCornerOnThread(card, corner)
			m.focusedPinID = card.id
			m.syncAllCardBorderColorsOnThread()
		}
		snap = m.snapshotLocked()
	})
	return snap, err
}

// MovePin repositions the Picture-in-Picture card identified by pinID to (x, y) in virtual screen coordinates.
func (m *OverlayManager) MovePin(pinID string, x int, y int, snap bool, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	var snapState pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.settings = settings
		m.movePinOnThread(pinID, x, y, snap, settings)
		snapState = m.snapshotLocked()
	})
	return snapState, err
}

// ResizePin updates the width and height of the Picture-in-Picture card identified by pinID.
func (m *OverlayManager) ResizePin(pinID string, width int, height int, settings pip.PipSettings) (pip.OverlaySnapshot, error) {
	var snapState pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		m.settings = settings
		m.resizePinOnThread(pinID, width, height, settings)
		snapState = m.snapshotLocked()
	})
	return snapState, err
}

// ListMonitors returns all connected desktop monitors in virtual screen coordinates.
func (m *OverlayManager) ListMonitors() ([]pip.MonitorInfo, error) {
	return enumMonitors()
}

// SetCropRegion applies a normalized sub-region crop (or clears it when nil/full) to pinID's card.
func (m *OverlayManager) SetCropRegion(pinID string, crop *pip.CropRegion) (pip.OverlaySnapshot, error) {
	var snap pip.OverlaySnapshot
	err := m.dispatchSync(func() {
		if card := m.byID[pinID]; card != nil {
			m.setCropRegionOnThread(card, crop)
		}
		snap = m.snapshotLocked()
	})
	return snap, err
}

// SetPaddingGuideVisible shows or hides the translucent blue safe-area overlay on the active monitor.
func (m *OverlayManager) SetPaddingGuideVisible(visible bool) error {
	return m.dispatchSync(func() {
		m.setPaddingGuideVisibleOnThread(visible)
	})
}

// Snapshot returns the current overlay state safely from any goroutine.
func (m *OverlayManager) Snapshot() pip.OverlaySnapshot {
	var snap pip.OverlaySnapshot
	if err := m.dispatchSync(func() {
		snap = m.snapshotLocked()
	}); err != nil {
		return pip.OverlaySnapshot{}
	}
	return snap
}

// Close destroys all Win32 overlay windows and terminates the message loop.
func (m *OverlayManager) Close() error {
	m.closeOnce.Do(func() {
		if host := m.hostHwnd.Load(); host != 0 {
			_, _, _ = procPostMessageW.Call(host, wmDestroy, 0, 0)
		}
		<-m.closedCh
	})
	return nil
}

func (m *OverlayManager) runThread() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	defer close(m.closedCh)

	if err := m.createHostWindow(); err != nil {
		m.readyCh <- err
		return
	}
	if err := m.createGuideWindow(); err != nil {
		if host := m.hostHwnd.Swap(0); host != 0 {
			overlayManagers.Delete(host)
			_, _, _ = procDestroyWindow.Call(host)
		}
		m.readyCh <- err
		return
	}
	m.applyHotkeyOnThread(m.settings.ClickThroughHotkey)
	m.readyCh <- nil

	var msg winMsg
	for {
		ret, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(ret) <= 0 {
			break
		}
		_, _, _ = procTranslateMessage.Call(uintptr(unsafe.Pointer(&msg)))
		_, _, _ = procDispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
	}

	if host := m.hostHwnd.Swap(0); host != 0 {
		overlayManagers.Delete(host)
	}
}

func (m *OverlayManager) createHostWindow() error {
	if err := ensureOverlayWindowClass(); err != nil {
		return err
	}

	titlePtr, _ := windows.UTF16PtrFromString("PeekBox Overlay Host")
	hwnd, _, createErr := procCreateWindowExW.Call(
		wsExToolWindow|wsExNoActivate,
		uintptr(unsafe.Pointer(overlayClassPtr)),
		uintptr(unsafe.Pointer(titlePtr)),
		wsPopup,
		0, 0, 0, 0,
		0, 0, overlayHInstance, 0,
	)
	if hwnd == 0 {
		return fmt.Errorf("CreateWindowExW host failed: %w", createErr)
	}

	m.hostHwnd.Store(hwnd)
	overlayManagers.Store(hwnd, m)
	return nil
}

func (m *OverlayManager) dispatchSync(fn func()) error {
	select {
	case <-m.closedCh:
		return fmt.Errorf("overlay manager closed")
	default:
	}

	cmd := dispatchCmd{fn: fn, done: make(chan struct{})}
	select {
	case m.cmdQueue <- cmd:
	case <-m.closedCh:
		return fmt.Errorf("overlay manager closed")
	}

	_, _, _ = procPostMessageW.Call(m.hostHwnd.Load(), wmAppDispatch, 0, 0)

	select {
	case <-cmd.done:
		return nil
	case <-m.closedCh:
		return fmt.Errorf("overlay manager closed")
	}
}

func (m *OverlayManager) drainDispatchQueue() {
	for {
		select {
		case cmd := <-m.cmdQueue:
			cmd.fn()
			close(cmd.done)
		default:
			return
		}
	}
}
