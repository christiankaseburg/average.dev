package config

import (
	"errors"
	"strings"
	"testing"
	"time"
)

type sampleConfig struct {
	BaseConfig
	Host        string        `env:"SAMPLE_HOST" default:"localhost"`
	Port        int           `env:"SAMPLE_PORT" default:"8080"`
	CookieHTTPS bool          `env:"SAMPLE_HTTPS" default:"false" default_prod:"true"`
	Timeout     time.Duration `env:"SAMPLE_TIMEOUT" default:"15m"`
	SecretKey   string        `env:"SAMPLE_SECRET" required_prod:"true"`
}

type validatedConfig struct {
	BaseConfig
	RequiredAlways string `env:"REQ_ALWAYS" required:"true"`
	Prefix         string `env:"PREFIX_VAL" default:"/api/"`
}

func (c *validatedConfig) Validate() error {
	c.Prefix = strings.TrimRight(c.Prefix, "/")
	if c.Prefix == "" {
		return errors.New("prefix must not be empty")
	}
	return nil
}

func TestLoad_DefaultsAndOverridesInDev(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("SAMPLE_PORT", "9090")

	cfg, err := Load[sampleConfig]()
	if err != nil {
		t.Fatalf("Load failed in dev: %v", err)
	}

	if !cfg.IsDev() || cfg.IsProd() {
		t.Fatalf("expected dev environment, got %q", cfg.Env)
	}
	if cfg.Host != "localhost" {
		t.Errorf("Host = %q, want localhost", cfg.Host)
	}
	if cfg.Port != 9090 {
		t.Errorf("Port = %d, want 9090", cfg.Port)
	}
	if cfg.CookieHTTPS {
		t.Errorf("CookieHTTPS = true, want false in dev")
	}
	if cfg.Timeout != 15*time.Minute {
		t.Errorf("Timeout = %v, want 15m", cfg.Timeout)
	}
}

func TestLoad_ProdDefaultsAndRequiredProd(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("SAMPLE_SECRET", "")

	if _, err := Load[sampleConfig](); err == nil {
		t.Fatal("expected error when required_prod field SAMPLE_SECRET is unset in production")
	}

	t.Setenv("SAMPLE_SECRET", "super-secret")
	cfg, err := Load[sampleConfig]()
	if err != nil {
		t.Fatalf("Load failed in prod: %v", err)
	}

	if !cfg.IsProd() {
		t.Fatalf("expected prod environment, got %q", cfg.Env)
	}
	if !cfg.CookieHTTPS {
		t.Errorf("expected CookieHTTPS to default to true in prod")
	}
}

func TestLoad_RequiredAndValidator(t *testing.T) {
	t.Setenv("REQ_ALWAYS", "")
	if _, err := Load[validatedConfig](); err == nil {
		t.Fatal("expected error for missing required field REQ_ALWAYS")
	}

	t.Setenv("REQ_ALWAYS", "present")
	t.Setenv("PREFIX_VAL", "/")
	if _, err := Load[validatedConfig](); err == nil {
		t.Fatal("expected Validate() error for empty normalized prefix")
	}

	t.Setenv("PREFIX_VAL", "/v1/")
	cfg, err := Load[validatedConfig]()
	if err != nil {
		t.Fatalf("Load failed: %v", err)
	}
	if cfg.Prefix != "/v1" {
		t.Errorf("Prefix = %q, want /v1", cfg.Prefix)
	}
}

func TestLoad_InvalidFieldValues(t *testing.T) {
	t.Setenv("SAMPLE_TIMEOUT", "not-a-duration")
	if _, err := Load[sampleConfig](); err == nil {
		t.Fatal("expected duration parse error")
	}

	t.Setenv("SAMPLE_TIMEOUT", "10s")
	t.Setenv("SAMPLE_HTTPS", "maybe")
	if _, err := Load[sampleConfig](); err == nil {
		t.Fatal("expected bool parse error")
	}
}
