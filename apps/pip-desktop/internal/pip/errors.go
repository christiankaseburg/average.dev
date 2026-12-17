package pip

import "errors"

var (
	// ErrInvalidWindowID indicates an invalid zero window ID was supplied.
	ErrInvalidWindowID = errors.New("invalid window id")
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
	// ErrPlatformUnsupported indicates the host OS does not satisfy minimum runtime requirements.
	ErrPlatformUnsupported = errors.New("platform requirements not met")
)
