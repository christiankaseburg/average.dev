package temporal

import (
	"average.dev/apps/home-api/internal/temporal/activities"
	"average.dev/apps/home-api/internal/temporal/workflows"

	"go.temporal.io/sdk/worker"
	"go.temporal.io/sdk/workflow"
)

// Register registers all Temporal workflows and activities on the given worker.
func Register(w worker.Worker) {
	w.RegisterWorkflowWithOptions(workflows.HelloWorldWorkflow, workflow.RegisterOptions{
		Name: WorkflowHelloWorld,
	})
	w.RegisterActivity(activities.PrintHelloWorld)
}
