package workflows_test

import (
	"testing"

	"average.dev/apps/home-api/internal/temporal/activities"
	"average.dev/apps/home-api/internal/temporal/workflows"

	"go.temporal.io/sdk/testsuite"
)

func TestHelloWorldWorkflow_DefaultName(t *testing.T) {
	var suite testsuite.WorkflowTestSuite
	env := suite.NewTestWorkflowEnvironment()
	env.RegisterActivity(activities.PrintHelloWorld)

	env.ExecuteWorkflow(workflows.HelloWorldWorkflow, workflows.HelloWorldInput{})

	if !env.IsWorkflowCompleted() {
		t.Fatal("expected workflow to complete")
	}
	if err := env.GetWorkflowError(); err != nil {
		t.Fatalf("unexpected workflow error: %v", err)
	}

	var result string
	if err := env.GetWorkflowResult(&result); err != nil {
		t.Fatalf("failed to get workflow result: %v", err)
	}
	if result != "Hello, World!" {
		t.Fatalf("expected %q, got %q", "Hello, World!", result)
	}
}

func TestHelloWorldWorkflow_CustomName(t *testing.T) {
	var suite testsuite.WorkflowTestSuite
	env := suite.NewTestWorkflowEnvironment()
	env.RegisterActivity(activities.PrintHelloWorld)

	env.ExecuteWorkflow(workflows.HelloWorldWorkflow, workflows.HelloWorldInput{Name: "Alice"})

	if !env.IsWorkflowCompleted() {
		t.Fatal("expected workflow to complete")
	}
	if err := env.GetWorkflowError(); err != nil {
		t.Fatalf("unexpected workflow error: %v", err)
	}

	var result string
	if err := env.GetWorkflowResult(&result); err != nil {
		t.Fatalf("failed to get workflow result: %v", err)
	}
	if result != "Hello, Alice!" {
		t.Fatalf("expected %q, got %q", "Hello, Alice!", result)
	}
}
