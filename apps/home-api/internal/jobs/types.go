package jobs

import "errors"

// JobType identifies a registered background job supported by the platform.
type JobType string

const (
	// JobHelloWorld triggers a greeting workflow that logs Hello World.
	JobHelloWorld JobType = "hello-world"
)

// HelloWorldPayload carries optional parameters for the hello-world job.
type HelloWorldPayload struct {
	Name string
}

// StartResult contains identifiers for a started background job execution.
type StartResult struct {
	WorkflowID string
	RunID      string
}

var (
	// ErrJobUnsupported indicates the requested job type is unknown or disabled.
	ErrJobUnsupported = errors.New("job type is not supported")
	// ErrDispatcherUnavailable indicates the job backend is not connected or unavailable.
	ErrDispatcherUnavailable = errors.New("job dispatcher is unavailable")
	// ErrInvalidPayload indicates the supplied job payload does not match the job schema.
	ErrInvalidPayload = errors.New("invalid job payload")
)
