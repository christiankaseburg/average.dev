package graphql

import (
	"average.dev/apps/home-api/internal/jobs"
	"average.dev/apps/home-api/internal/service"
)

// This file will not be regenerated automatically.
//
// It serves as dependency injection for your app, add any dependencies you require here.

type Resolver struct {
	AuthService   service.AuthService
	JobDispatcher jobs.Dispatcher
}
