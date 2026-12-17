package tray

import (
	"strings"
	"testing"

	"average.dev/apps/pip-desktop/internal/pip"
)

func TestTruncateTitleAndFormatters(t *testing.T) {
	t.Parallel()

	short := "RuneLite - Zezima"
	if got := TruncateTitle(short); got != short {
		t.Fatalf("expected %q unchanged, got %q", short, got)
	}

	longTitle := strings.Repeat("A", maxTitleLength+10)
	truncated := TruncateTitle(longTitle)
	if len([]rune(truncated)) != maxTitleLength || !strings.HasSuffix(truncated, "...") {
		t.Fatalf("expected truncated title of length %d with ellipsis, got %q", maxTitleLength, truncated)
	}

	if got := FormatStatusHeader(pip.PipState{}); got != "Picture-in-Picture: Idle (No Window Pinned)" {
		t.Fatalf("unexpected idle status header: %q", got)
	}
	activeHeader := FormatStatusHeader(pip.PipState{
		PinnedCards: []pip.PinnedCard{
			{TargetWindow: pip.WindowInfo{WindowID: 1, Title: "Discord"}},
		},
	})
	if activeHeader != "Pinned: Discord" {
		t.Fatalf("unexpected active status header: %q", activeHeader)
	}

	multiHeader := FormatStatusHeader(pip.PipState{
		PinnedCards: []pip.PinnedCard{
			{TargetWindow: pip.WindowInfo{WindowID: 1, Title: "Discord"}},
			{TargetWindow: pip.WindowInfo{WindowID: 2, Title: "RuneLite"}},
		},
	})
	if multiHeader != "Pinned: 2 Windows" {
		t.Fatalf("unexpected multi status header: %q", multiHeader)
	}

	label := FormatWindowMenuLabel(pip.WindowInfo{Title: "Discord", ProcessName: "Discord.exe"})
	if label != "Discord (Discord.exe)" {
		t.Fatalf("unexpected menu label: %q", label)
	}
}

func TestSelectVisibleWindowsAndOpacitySelection(t *testing.T) {
	t.Parallel()

	many := make([]pip.WindowInfo, maxTrayApps+5)
	for i := range many {
		many[i] = pip.WindowInfo{WindowID: uint64(i + 1)}
	}

	visible := SelectVisibleWindows(many)
	if len(visible) != maxTrayApps {
		t.Fatalf("expected %d visible windows, got %d", maxTrayApps, len(visible))
	}

	if !IsOpacitySelected(0.74, 0.75) {
		t.Fatal("expected 0.74 to match 0.75 preset")
	}
	if IsOpacitySelected(0.50, 0.75) {
		t.Fatal("expected 0.50 not to match 0.75 preset")
	}
}
