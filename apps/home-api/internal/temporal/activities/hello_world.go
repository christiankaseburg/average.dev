package activities

import (
	"context"
	"fmt"
	"strings"

	"go.temporal.io/sdk/activity"
)

// PrintHelloWorld logs a greeting message for the given name (or "World" when empty).
func PrintHelloWorld(ctx context.Context, name string) (string, error) {
	target := strings.TrimSpace(name)
	if target == "" {
		target = "World"
	}

	greeting := fmt.Sprintf("Hello, %s!", target)
	activity.GetLogger(ctx).Info(greeting)
	return greeting, nil
}
