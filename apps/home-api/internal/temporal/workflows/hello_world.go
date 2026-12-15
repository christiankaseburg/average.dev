package workflows

import (
	"time"

	"average.dev/apps/home-api/internal/temporal/activities"

	"go.temporal.io/sdk/workflow"
)

// HelloWorldInput defines the payload passed to HelloWorldWorkflow.
type HelloWorldInput struct {
	Name string
}

// HelloWorldWorkflow executes the PrintHelloWorld activity and returns the greeting.
func HelloWorldWorkflow(ctx workflow.Context, input HelloWorldInput) (string, error) {
	activityCtx := workflow.WithActivityOptions(ctx, workflow.ActivityOptions{
		StartToCloseTimeout: 10 * time.Second,
	})

	var result string
	err := workflow.ExecuteActivity(activityCtx, activities.PrintHelloWorld, input.Name).Get(ctx, &result)
	if err != nil {
		return "", err
	}

	return result, nil
}
