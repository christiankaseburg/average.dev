package config

import "testing"

func TestParseEnvironment(t *testing.T) {
	cases := []struct {
		raw  string
		want Environment
	}{
		{raw: "", want: EnvDevelopment},
		{raw: "development", want: EnvDevelopment},
		{raw: "DEV", want: EnvDevelopment},
		{raw: "production", want: EnvProduction},
		{raw: " PROD ", want: EnvProduction},
		{raw: "staging", want: EnvDevelopment},
	}

	for _, tc := range cases {
		got := ParseEnvironment(tc.raw)
		if got != tc.want {
			t.Errorf("ParseEnvironment(%q) = %q, want %q", tc.raw, got, tc.want)
		}
	}
}

func TestLoadEnvironment_AndBaseConfig(t *testing.T) {
	t.Setenv("APP_ENV", "")
	base := BaseConfig{Env: LoadEnvironment()}
	if !base.IsDev() || base.IsProd() {
		t.Fatalf("expected default env to be dev, got %q", base.Env)
	}

	t.Setenv("APP_ENV", "production")
	base = BaseConfig{Env: LoadEnvironment()}
	if !base.IsProd() || base.IsDev() || base.Env.String() != "production" {
		t.Fatalf("expected production env, got %q", base.Env)
	}
}
