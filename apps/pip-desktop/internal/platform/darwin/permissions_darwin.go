//go:build darwin

package darwin

/*
#cgo darwin CFLAGS: -mmacosx-version-min=14.0
#cgo darwin LDFLAGS: -mmacosx-version-min=14.0 -framework Cocoa -framework CoreGraphics -framework ScreenCaptureKit -framework CoreMedia -framework CoreVideo -framework IOSurface -framework QuartzCore
#include "darwin_cgo.h"
*/
import "C"
import "fmt"

// QueryOSVersion returns the macOS major, minor, and patch version numbers.
func QueryOSVersion() (major, minor, patch int) {
	v := C.peekbox_darwin_os_version()
	return int(v.major), int(v.minor), int(v.patch)
}

// PermissionManager checks and requests macOS Screen Recording consent via TCC/CoreGraphics.
type PermissionManager struct{}

// NewPermissionManager constructs a macOS PermissionManager.
func NewPermissionManager() *PermissionManager {
	return &PermissionManager{}
}

// HasScreenCapturePermission reports whether Screen Recording access is currently granted.
func (p *PermissionManager) HasScreenCapturePermission() bool {
	return bool(C.peekbox_darwin_has_screen_capture_permission())
}

// RequestScreenCapturePermission triggers the macOS Screen Recording permission prompt if needed.
func (p *PermissionManager) RequestScreenCapturePermission() (bool, error) {
	granted := bool(C.peekbox_darwin_request_screen_capture_permission())
	return granted, nil
}

// OpenScreenCaptureSettings opens System Settings -> Privacy & Security -> Screen Recording.
func (p *PermissionManager) OpenScreenCaptureSettings() error {
	if !bool(C.peekbox_darwin_open_screen_capture_settings()) {
		return fmt.Errorf("unable to open System Settings Screen Recording pane")
	}
	return nil
}
