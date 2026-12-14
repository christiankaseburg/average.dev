package config

import (
	"os"
	"strings"
)

// Environment represents the runtime deployment environment for an application.
type Environment string

const (
	// EnvDevelopment is the default local development environment.
	EnvDevelopment Environment = "development"
	// EnvProduction is the live production environment.
	EnvProduction Environment = "production"
)

// BaseConfig can be embedded in any application Config struct to inherit
// standard APP_ENV parsing and IsDev/IsProd helpers.
type BaseConfig struct {
	Env Environment `env:"APP_ENV" default:"development"`
}

// IsDev returns true when running in the development environment.
func (b BaseConfig) IsDev() bool {
	return b.Env.IsDev()
}

// IsProd returns true when running in the production environment.
func (b BaseConfig) IsProd() bool {
	return b.Env.IsProd()
}

// ParseEnvironment normalizes an environment string into EnvDevelopment or EnvProduction.
// Any unrecognized or empty value defaults to EnvDevelopment.
func ParseEnvironment(raw string) Environment {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "production", "prod":
		return EnvProduction
	case "development", "dev", "":
		return EnvDevelopment
	default:
		return EnvDevelopment
	}
}

// LoadEnvironment reads APP_ENV from the process environment, defaulting to EnvDevelopment.
func LoadEnvironment() Environment {
	return ParseEnvironment(os.Getenv("APP_ENV"))
}

// IsDev returns true when running in the development environment.
func (e Environment) IsDev() bool {
	return e == EnvDevelopment
}

// IsProd returns true when running in the production environment.
func (e Environment) IsProd() bool {
	return e == EnvProduction
}

// String returns the string representation of the environment.
func (e Environment) String() string {
	return string(e)
}
