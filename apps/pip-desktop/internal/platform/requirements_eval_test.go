package platform

import "testing"

func TestEvaluateWindowsRequirements(t *testing.T) {
	t.Parallel()

	win11 := EvaluateWindowsRequirements(10, 0, 22631)
	if !win11.IsSupported || win11.OS != "windows" || !win11.SupportsTitlebarExclusion {
		t.Fatalf("expected Windows 11 to be supported, got %+v", win11)
	}

	win10Min := EvaluateWindowsRequirements(10, 0, 17763)
	if !win10Min.IsSupported {
		t.Fatalf("expected Windows 10 build 17763 to be supported, got %+v", win10Min)
	}

	win10Old := EvaluateWindowsRequirements(10, 0, 15063)
	if win10Old.IsSupported || len(win10Old.Requirements) != 1 || !win10Old.Requirements[0].Blocking || win10Old.Requirements[0].Satisfied {
		t.Fatalf("expected Windows 10 build 15063 to fail blocking check, got %+v", win10Old)
	}
}

func TestEvaluateDarwinRequirements(t *testing.T) {
	t.Parallel()

	sonomaNoConsent := EvaluateDarwinRequirements(14, 6, 1, false)
	if !sonomaNoConsent.IsSupported || sonomaNoConsent.OS != "darwin" || sonomaNoConsent.SupportsTitlebarExclusion {
		t.Fatalf("expected macOS 14.6.1 to be supported without titlebar exclusion, got %+v", sonomaNoConsent)
	}
	if !sonomaNoConsent.RequiresScreenCaptureConsent || sonomaNoConsent.HasScreenCaptureConsent {
		t.Fatalf("expected ScreenCaptureConsent required and ungranted, got %+v", sonomaNoConsent)
	}

	ventura := EvaluateDarwinRequirements(13, 6, 0, true)
	if ventura.IsSupported {
		t.Fatalf("expected macOS 13.6.0 to fail blocking version check, got %+v", ventura)
	}
	if !ventura.Requirements[0].Blocking || ventura.Requirements[0].Satisfied {
		t.Fatalf("expected blocking os-version requirement unsatisfied, got %+v", ventura.Requirements[0])
	}
}

func TestEvaluateUnsupportedPlatform(t *testing.T) {
	t.Parallel()

	linux := EvaluateUnsupportedPlatform("linux")
	if linux.IsSupported || len(linux.Requirements) != 1 || !linux.Requirements[0].Blocking {
		t.Fatalf("expected unsupported blocking requirement for linux, got %+v", linux)
	}
}
