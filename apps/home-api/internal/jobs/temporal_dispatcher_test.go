package jobs

import (
	"context"
	"errors"
	"strings"
	"testing"

	"average.dev/apps/home-api/internal/temporal"
	"average.dev/apps/home-api/internal/temporal/workflows"

	"go.temporal.io/sdk/client"
)

type fakeWorkflowRun struct {
	client.WorkflowRun
	id    string
	runID string
}

func (f *fakeWorkflowRun) GetID() string    { return f.id }
func (f *fakeWorkflowRun) GetRunID() string { return f.runID }

type fakeWorkflowStarter struct {
	called   bool
	options  client.StartWorkflowOptions
	workflow any
	args     []any
	run      client.WorkflowRun
	err      error
}

func (f *fakeWorkflowStarter) ExecuteWorkflow(
	_ context.Context,
	options client.StartWorkflowOptions,
	workflow any,
	args ...any,
) (client.WorkflowRun, error) {
	f.called = true
	f.options = options
	f.workflow = workflow
	f.args = args
	if f.err != nil {
		return nil, f.err
	}
	return f.run, nil
}

func TestTemporalDispatcher_NilClientUnavailable(t *testing.T) {
	d := NewTemporalDispatcher(nil, "")

	supported, err := d.Supports(context.Background(), JobHelloWorld)
	if supported {
		t.Fatal("expected Supports to return false when client is nil")
	}
	if !errors.Is(err, ErrDispatcherUnavailable) {
		t.Fatalf("expected ErrDispatcherUnavailable, got %v", err)
	}

	_, startErr := d.Start(context.Background(), JobHelloWorld, nil)
	if !errors.Is(startErr, ErrDispatcherUnavailable) {
		t.Fatalf("expected ErrDispatcherUnavailable on Start, got %v", startErr)
	}
}

func TestTemporalDispatcher_UnsupportedJob(t *testing.T) {
	starter := &fakeWorkflowStarter{}
	d := newTemporalDispatcherWithStarter(starter, "")

	supported, err := d.Supports(context.Background(), JobType("unknown-job"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if supported {
		t.Fatal("expected unknown job not to be supported")
	}

	_, startErr := d.Start(context.Background(), JobType("unknown-job"), nil)
	if !errors.Is(startErr, ErrJobUnsupported) {
		t.Fatalf("expected ErrJobUnsupported, got %v", startErr)
	}
	if starter.called {
		t.Fatal("expected ExecuteWorkflow not to be called for unsupported job")
	}
}

func TestTemporalDispatcher_InvalidPayload(t *testing.T) {
	starter := &fakeWorkflowStarter{}
	d := newTemporalDispatcherWithStarter(starter, "")

	_, err := d.Start(context.Background(), JobHelloWorld, 12345)
	if !errors.Is(err, ErrInvalidPayload) {
		t.Fatalf("expected ErrInvalidPayload, got %v", err)
	}
	if starter.called {
		t.Fatal("expected ExecuteWorkflow not to be called for invalid payload")
	}
}

func TestTemporalDispatcher_StartsHelloWorld(t *testing.T) {
	starter := &fakeWorkflowStarter{
		run: &fakeWorkflowRun{id: "wf-123", runID: "run-456"},
	}
	d := newTemporalDispatcherWithStarter(starter, "custom-queue")

	supported, err := d.Supports(context.Background(), JobHelloWorld)
	if err != nil {
		t.Fatalf("unexpected error from Supports: %v", err)
	}
	if !supported {
		t.Fatal("expected JobHelloWorld to be supported")
	}

	res, err := d.Start(context.Background(), JobHelloWorld, HelloWorldPayload{Name: "Bob"})
	if err != nil {
		t.Fatalf("unexpected error from Start: %v", err)
	}
	if !starter.called {
		t.Fatal("expected ExecuteWorkflow to be called")
	}
	if starter.options.TaskQueue != "custom-queue" {
		t.Fatalf("expected task queue %q, got %q", "custom-queue", starter.options.TaskQueue)
	}
	if !strings.HasPrefix(starter.options.ID, "hello-world-") {
		t.Fatalf("expected workflow ID prefix hello-world-, got %q", starter.options.ID)
	}
	if starter.workflow != temporal.WorkflowHelloWorld {
		t.Fatalf("expected workflow %q, got %v", temporal.WorkflowHelloWorld, starter.workflow)
	}
	if len(starter.args) != 1 {
		t.Fatalf("expected 1 workflow arg, got %d", len(starter.args))
	}
	input, ok := starter.args[0].(workflows.HelloWorldInput)
	if !ok || input.Name != "Bob" {
		t.Fatalf("expected HelloWorldInput{Name: Bob}, got %#v", starter.args[0])
	}
	if res.WorkflowID != "wf-123" || res.RunID != "run-456" {
		t.Fatalf("unexpected StartResult: %#v", res)
	}
}
