package jobs

import "context"

// Dispatcher decouples application callers from the underlying job orchestration engine
// and allows pre-flight support checks before dispatching a job.
type Dispatcher interface {
	Supports(ctx context.Context, jobType JobType) (bool, error)
	Start(ctx context.Context, jobType JobType, payload any) (*StartResult, error)
}
