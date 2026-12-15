package graphql

import (
	"context"
	"errors"
	"testing"

	"average.dev/apps/home-api/internal/auth"
	"average.dev/apps/home-api/internal/jobs"

	"github.com/vektah/gqlparser/v2/gqlerror"
)

type fakeJobDispatcher struct {
	supported   bool
	supportsErr error
	startRes    *jobs.StartResult
	startErr    error
	lastJobType jobs.JobType
	lastPayload any
	startCalled bool
}

func (f *fakeJobDispatcher) Supports(_ context.Context, jobType jobs.JobType) (bool, error) {
	f.lastJobType = jobType
	if f.supportsErr != nil {
		return false, f.supportsErr
	}
	return f.supported, nil
}

func (f *fakeJobDispatcher) Start(_ context.Context, jobType jobs.JobType, payload any) (*jobs.StartResult, error) {
	f.startCalled = true
	f.lastJobType = jobType
	f.lastPayload = payload
	if f.startErr != nil {
		return nil, f.startErr
	}
	return f.startRes, nil
}

func TestStartHelloWorldJob_Unauthenticated(t *testing.T) {
	resolver := &Resolver{JobDispatcher: &fakeJobDispatcher{supported: true}}
	_, err := resolver.Mutation().StartHelloWorldJob(context.Background(), nil)
	assertGQLCode(t, err, "UNAUTHENTICATED")
}

func TestStartHelloWorldJob_Unavailable(t *testing.T) {
	ctx := auth.WithActor(context.Background(), &auth.Actor{UserID: 1, Role: auth.RoleReader})
	dispatcher := &fakeJobDispatcher{supportsErr: jobs.ErrDispatcherUnavailable}
	resolver := &Resolver{JobDispatcher: dispatcher}

	_, err := resolver.Mutation().StartHelloWorldJob(ctx, nil)
	assertGQLCode(t, err, "JOB_UNAVAILABLE")
	if dispatcher.startCalled {
		t.Fatal("expected Start not to be called when dispatcher is unavailable")
	}
}

func TestStartHelloWorldJob_Unsupported(t *testing.T) {
	ctx := auth.WithActor(context.Background(), &auth.Actor{UserID: 1, Role: auth.RoleReader})
	dispatcher := &fakeJobDispatcher{supported: false}
	resolver := &Resolver{JobDispatcher: dispatcher}

	_, err := resolver.Mutation().StartHelloWorldJob(ctx, nil)
	assertGQLCode(t, err, "JOB_UNSUPPORTED")
	if dispatcher.startCalled {
		t.Fatal("expected Start not to be called when job is unsupported")
	}
}

func TestStartHelloWorldJob_Success(t *testing.T) {
	ctx := auth.WithActor(context.Background(), &auth.Actor{UserID: 1, Role: auth.RoleReader})
	dispatcher := &fakeJobDispatcher{
		supported: true,
		startRes: &jobs.StartResult{
			WorkflowID: "hello-world-1",
			RunID:      "run-1",
		},
	}
	resolver := &Resolver{JobDispatcher: dispatcher}

	name := "Chris"
	res, err := resolver.Mutation().StartHelloWorldJob(ctx, &name)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !dispatcher.startCalled {
		t.Fatal("expected Start to be called")
	}
	if dispatcher.lastJobType != jobs.JobHelloWorld {
		t.Fatalf("expected job type %q, got %q", jobs.JobHelloWorld, dispatcher.lastJobType)
	}
	payload, ok := dispatcher.lastPayload.(jobs.HelloWorldPayload)
	if !ok || payload.Name != "Chris" {
		t.Fatalf("expected HelloWorldPayload{Name: Chris}, got %#v", dispatcher.lastPayload)
	}
	if res.WorkflowID != "hello-world-1" || res.RunID != "run-1" {
		t.Fatalf("unexpected result: %#v", res)
	}
}

func assertGQLCode(t *testing.T, err error, expectedCode string) {
	t.Helper()
	var gqlErr *gqlerror.Error
	if !errors.As(err, &gqlErr) {
		t.Fatalf("expected *gqlerror.Error, got %T (%v)", err, err)
	}
	if gqlErr.Extensions["code"] != expectedCode {
		t.Fatalf("expected GQL code %q, got %v", expectedCode, gqlErr.Extensions["code"])
	}
}
