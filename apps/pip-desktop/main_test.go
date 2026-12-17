package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestWaitForDevServer(t *testing.T) {
	t.Parallel()

	if err := waitForDevServer("", 50*time.Millisecond); err != nil {
		t.Fatalf("expected empty URL to return nil, got %v", err)
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	if err := waitForDevServer(srv.URL, time.Second); err != nil {
		t.Fatalf("expected live server to become ready, got %v", err)
	}

	closedSrv := httptest.NewServer(http.NewServeMux())
	closedURL := closedSrv.URL
	closedSrv.Close()

	if err := waitForDevServer(closedURL, 150*time.Millisecond); err == nil {
		t.Fatal("expected timeout error when dev server port is closed")
	}
}

func TestParseCLIOptions(t *testing.T) {
	t.Parallel()

	defaults, err := parseCLIOptions(nil)
	if err != nil {
		t.Fatalf("unexpected error parsing empty args: %v", err)
	}
	if defaults.minimized {
		t.Fatal("expected minimized=false by default")
	}

	minimized, err := parseCLIOptions([]string{"--minimized"})
	if err != nil {
		t.Fatalf("unexpected error parsing --minimized: %v", err)
	}
	if !minimized.minimized {
		t.Fatal("expected minimized=true when --minimized is set")
	}

	if _, err := parseCLIOptions([]string{"--unknown-flag"}); err == nil {
		t.Fatal("expected error for unknown flag")
	}
}
