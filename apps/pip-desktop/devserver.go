package main

import (
	"context"
	"fmt"
	"net"
	"net/url"
	"time"
)

func waitForDevServer(rawURL string, timeout time.Duration) error {
	if rawURL == "" {
		return nil
	}
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return fmt.Errorf("parse dev server url: %w", err)
	}
	if parsed.Host == "" {
		return fmt.Errorf("dev server url missing host: %q", rawURL)
	}

	network := "tcp"
	if host := parsed.Hostname(); host == "localhost" || host == "127.0.0.1" {
		network = "tcp4"
	}

	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	dialer := &net.Dialer{Timeout: 250 * time.Millisecond}
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()

	for {
		conn, dialErr := dialer.DialContext(ctx, network, parsed.Host)
		if dialErr == nil {
			_ = conn.Close()
			return nil
		}

		select {
		case <-ctx.Done():
			return fmt.Errorf("timed out waiting for %s: %w", parsed.Host, dialErr)
		case <-ticker.C:
		}
	}
}
