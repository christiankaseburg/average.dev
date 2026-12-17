//go:build windows

package win32

import "golang.org/x/sys/windows"

// QueryOSVersion returns the Windows major, minor, and build version numbers.
func QueryOSVersion() (major, minor, build uint32) {
	v := windows.RtlGetVersion()
	if v == nil {
		return 0, 0, 0
	}
	return v.MajorVersion, v.MinorVersion, v.BuildNumber
}
