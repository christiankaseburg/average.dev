package platform

import (
	"fmt"

	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	minWindowsMajor uint32 = 10
	minWindowsBuild uint32 = 17763 // Windows 10 1809
	win11MinBuild   uint32 = 22000
	minDarwinMajor  int    = 14 // macOS 14.0 Sonoma
)

// EvaluateWindowsRequirements evaluates whether the Windows OS version meets PeekBox prerequisites.
func EvaluateWindowsRequirements(major, minor, build uint32) pip.PlatformInfo {
	supported := major > minWindowsMajor || (major == minWindowsMajor && build >= minWindowsBuild)
	osLabel := formatWindowsVersion(major, minor, build)

	req := pip.RequirementStatus{
		ID:          "os-version",
		Title:       "Windows 10 (1809) or later required",
		Description: "PeekBox requires Windows 10 version 1809 (Build 17763) or Windows 11 for WebView2 and Desktop Window Manager live overlays. Please update Windows and relaunch PeekBox.",
		Required:    "Windows 10 (Build 17763)+",
		Current:     osLabel,
		Satisfied:   supported,
		Blocking:    true,
	}

	return pip.PlatformInfo{
		OS:                           "windows",
		OSVersion:                    osLabel,
		IsSupported:                  supported,
		SupportsTitlebarExclusion:    true,
		SupportsClickThrough:         true,
		SupportsGlobalHotkey:         true,
		RequiresScreenCaptureConsent: false,
		HasScreenCaptureConsent:      true,
		Requirements:                 []pip.RequirementStatus{req},
	}
}

// EvaluateDarwinRequirements evaluates whether the macOS version and capture permission meet PeekBox prerequisites.
func EvaluateDarwinRequirements(major, minor, patch int, hasScreenCapture bool) pip.PlatformInfo {
	supported := major >= minDarwinMajor
	osLabel := fmt.Sprintf("macOS %d.%d.%d", major, minor, patch)

	osReq := pip.RequirementStatus{
		ID:          "os-version",
		Title:       "macOS 14.0 (Sonoma) or later required",
		Description: "PeekBox requires macOS 14.0 (Sonoma) or later for ScreenCaptureKit live window mirroring and snapshot capture. Please upgrade macOS in System Settings > General > Software Update.",
		Required:    "macOS 14.0+",
		Current:     osLabel,
		Satisfied:   supported,
		Blocking:    true,
	}

	consentCurrent := "Not Granted"
	if hasScreenCapture {
		consentCurrent = "Granted"
	}
	permReq := pip.RequirementStatus{
		ID:          "screen-capture-permission",
		Title:       "Screen Recording permission",
		Description: "PeekBox needs Screen Recording access to read window titles and mirror live windows.",
		Required:    "Granted",
		Current:     consentCurrent,
		Satisfied:   hasScreenCapture,
		Blocking:    false,
		ActionLabel: "Grant Permission",
	}

	return pip.PlatformInfo{
		OS:                           "darwin",
		OSVersion:                    osLabel,
		IsSupported:                  supported,
		SupportsTitlebarExclusion:    false,
		SupportsClickThrough:         true,
		SupportsGlobalHotkey:         true,
		RequiresScreenCaptureConsent: true,
		HasScreenCaptureConsent:      hasScreenCapture,
		Requirements:                 []pip.RequirementStatus{osReq, permReq},
	}
}

// EvaluateUnsupportedPlatform constructs a blocking PlatformInfo for unsupported host operating systems.
func EvaluateUnsupportedPlatform(goos string) pip.PlatformInfo {
	return pip.PlatformInfo{
		OS:          goos,
		OSVersion:   goos,
		IsSupported: false,
		Requirements: []pip.RequirementStatus{
			{
				ID:          "os-supported",
				Title:       "Unsupported Operating System",
				Description: "PeekBox currently supports macOS 14.0 (Sonoma)+ and Windows 10 (1809)+.",
				Required:    "macOS 14.0+ or Windows 10 (1809)+",
				Current:     goos,
				Satisfied:   false,
				Blocking:    true,
			},
		},
	}
}

func formatWindowsVersion(major, minor, build uint32) string {
	if major == 10 && build >= win11MinBuild {
		return fmt.Sprintf("Windows 11 (Build %d)", build)
	}
	if major == 10 {
		return fmt.Sprintf("Windows 10 (Build %d)", build)
	}
	return fmt.Sprintf("Windows %d.%d (Build %d)", major, minor, build)
}
