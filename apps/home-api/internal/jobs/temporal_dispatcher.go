package jobs

import (
	"context"
	"fmt"
	"strings"

	"average.dev/apps/home-api/internal/temporal"
	"average.dev/apps/home-api/internal/temporal/workflows"

	"github.com/google/uuid"
	"go.temporal.io/sdk/client"
)

// WorkflowStarter abstracts Temporal's workflow execution method for testability.
type WorkflowStarter interface {
	ExecuteWorkflow(
		ctx context.Context,
		options client.StartWorkflowOptions,
		workflow any,
		args ...any,
	) (client.WorkflowRun, error)
}

type jobDefinition struct {
	workflowName string
	taskQueue    string
	enabled      bool
	buildArgs    func(payload any) ([]any, error)
}

// TemporalDispatcher implements Dispatcher backed by Temporal workflows.
type TemporalDispatcher struct {
	starter     WorkflowStarter
	definitions map[JobType]jobDefinition
}

// NewTemporalDispatcher creates a Dispatcher backed by the provided Temporal client.
// If c is nil (for example when Temporal failed to connect on startup), the dispatcher
// remains safe to query and fails job requests with ErrDispatcherUnavailable.
func NewTemporalDispatcher(c client.Client, defaultTaskQueue string) *TemporalDispatcher {
	var starter WorkflowStarter
	if c != nil {
		starter = c
	}
	return newTemporalDispatcherWithStarter(starter, defaultTaskQueue)
}

func newTemporalDispatcherWithStarter(starter WorkflowStarter, defaultTaskQueue string) *TemporalDispatcher {
	queue := strings.TrimSpace(defaultTaskQueue)
	if queue == "" {
		queue = temporal.DefaultTaskQueue
	}

	definitions := map[JobType]jobDefinition{
		JobHelloWorld: {
			workflowName: temporal.WorkflowHelloWorld,
			taskQueue:    queue,
			enabled:      true,
			buildArgs:    buildHelloWorldArgs,
		},
	}

	return &TemporalDispatcher{
		starter:     starter,
		definitions: definitions,
	}
}

// Supports reports whether the given job type is registered, enabled, and ready to dispatch.
func (d *TemporalDispatcher) Supports(_ context.Context, jobType JobType) (bool, error) {
	if d == nil || d.starter == nil {
		return false, ErrDispatcherUnavailable
	}

	def, ok := d.definitions[jobType]
	return ok && def.enabled, nil
}

// Start validates support and payload for jobType, then starts the backing Temporal workflow.
func (d *TemporalDispatcher) Start(ctx context.Context, jobType JobType, payload any) (*StartResult, error) {
	supported, err := d.Supports(ctx, jobType)
	if err != nil {
		return nil, err
	}
	if !supported {
		return nil, fmt.Errorf("%w: %s", ErrJobUnsupported, jobType)
	}

	def := d.definitions[jobType]
	args, err := def.buildArgs(payload)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidPayload, err)
	}

	options := client.StartWorkflowOptions{
		ID:        fmt.Sprintf("%s-%s", jobType, uuid.NewString()),
		TaskQueue: def.taskQueue,
	}

	run, err := d.starter.ExecuteWorkflow(ctx, options, def.workflowName, args...)
	if err != nil {
		return nil, fmt.Errorf("execute workflow %s: %w", def.workflowName, err)
	}

	return &StartResult{
		WorkflowID: run.GetID(),
		RunID:      run.GetRunID(),
	}, nil
}

func buildHelloWorldArgs(payload any) ([]any, error) {
	switch p := payload.(type) {
	case nil:
		return []any{workflows.HelloWorldInput{}}, nil
	case HelloWorldPayload:
		return []any{workflows.HelloWorldInput{Name: p.Name}}, nil
	case *HelloWorldPayload:
		if p == nil {
			return []any{workflows.HelloWorldInput{}}, nil
		}
		return []any{workflows.HelloWorldInput{Name: p.Name}}, nil
	default:
		return nil, fmt.Errorf("expected HelloWorldPayload, got %T", payload)
	}
}
