package pip

import "errors"

var (
	// ErrInvalidWindowHandle indicates an invalid zero HWND was supplied.
	ErrInvalidWindowHandle = errors.New("invalid window handle")
	// ErrInvalidPinID indicates an empty pin ID was supplied.
	ErrInvalidPinID = errors.New("invalid pin id")
	// ErrEnumeratorUnavailable indicates no WindowEnumerator implementation was configured.
	ErrEnumeratorUnavailable = errors.New("window enumerator unavailable")
	// ErrOverlayUnavailable indicates no OverlayController implementation was configured.
	ErrOverlayUnavailable = errors.New("overlay controller unavailable")
	// ErrNoActiveWindow indicates an operation requiring a pinned target window was called while idle.
	ErrNoActiveWindow = errors.New("no active window pinned to Picture-in-Picture")
	// ErrUnsupportedCorner indicates an unknown corner name was requested.
	ErrUnsupportedCorner = errors.New("unsupported corner")
)
