package config

import (
	"errors"
	"strings"
	"time"

	sharedconfig "average.dev/libs/go/config"
)

// Config defines the environment-backed configuration for home-api.
type Config struct {
	sharedconfig.BaseConfig

	GoogleIssuer       string        `env:"GOOGLE_ISSUER"`
	GoogleClientID     string        `env:"GOOGLE_CLIENT_ID"`
	GoogleClientSecret string        `env:"GOOGLE_CLIENT_SECRET"`
	GoogleRedirectURI  string        `env:"GOOGLE_REDIRECT_URI"`
	JWTActiveKID       string        `env:"JWT_ACTIVE_KID" default:"v1"`
	JWTPrivateKeyPEM   string        `env:"JWT_PRIVATE_KEY_PEM" required_prod:"true"`
	JWTPublicKeysJSON  string        `env:"JWT_PUBLIC_KEYS_JSON"`
	JWTIssuer          string        `env:"JWT_ISSUER" default:"home-api"`
	JWTAudience        string        `env:"JWT_AUDIENCE" default:"home-web"`
	JWTAccessTTL       time.Duration `env:"JWT_ACCESS_TTL" default:"15m"`
	RefreshTokenTTL    time.Duration `env:"REFRESH_TOKEN_TTL" default:"168h"`
	FrontendURL        string        `env:"FRONTEND_URL" default:"http://localhost:4200"`
	CookieSecure       bool          `env:"COOKIE_SECURE" default:"false" default_prod:"true"`
	DatabaseURL        string        `env:"DATABASE_URL"`
	TemporalAddress    string        `env:"TEMPORAL_ADDRESS" default:"localhost:7233"`
	TemporalNamespace  string        `env:"TEMPORAL_NAMESPACE" default:"default"`
	TemporalTaskQueue  string        `env:"TEMPORAL_TASK_QUEUE" default:"home-tasks"`
}

// Load populates and validates Config from environment variables.
func Load() (*Config, error) {
	return sharedconfig.Load[Config]()
}

// Validate normalizes and verifies loaded configuration values.
func (c *Config) Validate() error {
	c.FrontendURL = strings.TrimRight(c.FrontendURL, "/")
	if c.JWTAccessTTL <= 0 {
		return errors.New("JWT_ACCESS_TTL must be positive")
	}
	if c.RefreshTokenTTL <= 0 {
		return errors.New("REFRESH_TOKEN_TTL must be positive")
	}
	return nil
}
