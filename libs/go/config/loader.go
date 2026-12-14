package config

import (
	"errors"
	"fmt"
	"os"
	"reflect"
	"strconv"
	"strings"
	"time"
)

// Validator can be implemented by application config structs to run custom
// validation or normalization after environment variables are loaded.
type Validator interface {
	Validate() error
}

// Load populates a config struct T from environment variables using struct tags:
//   - env:"VAR_NAME"
//   - default:"value"
//   - default_prod:"value"
//   - required:"true"
//   - required_prod:"true"
//
// If *T implements Validator, Validate() is invoked after all fields are populated.
func Load[T any]() (*T, error) {
	var cfg T
	val := reflect.ValueOf(&cfg).Elem()
	if val.Kind() != reflect.Struct {
		return nil, errors.New("config target must be a struct")
	}

	env := LoadEnvironment()
	if err := populateStruct(val, env); err != nil {
		return nil, err
	}

	if validator, ok := any(&cfg).(Validator); ok {
		if err := validator.Validate(); err != nil {
			return nil, fmt.Errorf("validate config: %w", err)
		}
	}

	return &cfg, nil
}

func populateStruct(val reflect.Value, env Environment) error {
	typ := val.Type()
	for i := 0; i < typ.NumField(); i++ {
		fieldType := typ.Field(i)
		fieldVal := val.Field(i)

		if !fieldVal.CanSet() {
			continue
		}

		if fieldType.Anonymous && fieldVal.Kind() == reflect.Struct {
			if err := populateStruct(fieldVal, env); err != nil {
				return err
			}
			continue
		}

		if err := populateField(fieldType, fieldVal, env); err != nil {
			return err
		}
	}
	return nil
}

func populateField(fieldType reflect.StructField, fieldVal reflect.Value, env Environment) error {
	envKey := strings.TrimSpace(fieldType.Tag.Get("env"))
	if envKey == "" {
		return nil
	}

	rawVal, err := resolveFieldValue(fieldType, envKey, env)
	if err != nil {
		return err
	}
	if rawVal == "" {
		return nil
	}

	return assignFieldValue(fieldType, fieldVal, envKey, rawVal)
}

func resolveFieldValue(fieldType reflect.StructField, envKey string, env Environment) (string, error) {
	if raw, exists := os.LookupEnv(envKey); exists {
		trimmed := strings.TrimSpace(raw)
		if trimmed != "" {
			return trimmed, nil
		}
	}

	isRequired := fieldType.Tag.Get("required") == "true"
	isRequiredProd := fieldType.Tag.Get("required_prod") == "true" && env.IsProd()
	if isRequired || isRequiredProd {
		return "", fmt.Errorf("missing required environment variable %s", envKey)
	}

	if env.IsProd() {
		if prodDefault := fieldType.Tag.Get("default_prod"); prodDefault != "" {
			return prodDefault, nil
		}
	}
	return fieldType.Tag.Get("default"), nil
}

var durationType = reflect.TypeOf(time.Duration(0))
var environmentType = reflect.TypeOf(Environment(""))

func assignFieldValue(fieldType reflect.StructField, fieldVal reflect.Value, envKey, rawVal string) error {
	if fieldVal.Type() == environmentType {
		fieldVal.SetString(string(ParseEnvironment(rawVal)))
		return nil
	}

	if fieldVal.Type() == durationType {
		parsed, err := time.ParseDuration(rawVal)
		if err != nil {
			return fmt.Errorf("invalid duration for %s (%s): %w", envKey, fieldType.Name, err)
		}
		fieldVal.SetInt(int64(parsed))
		return nil
	}

	switch fieldVal.Kind() {
	case reflect.String:
		fieldVal.SetString(rawVal)
	case reflect.Bool:
		parsed, err := parseBool(rawVal)
		if err != nil {
			return fmt.Errorf("invalid bool for %s (%s): %w", envKey, fieldType.Name, err)
		}
		fieldVal.SetBool(parsed)
	case reflect.Int, reflect.Int64:
		parsed, err := strconv.ParseInt(rawVal, 10, 64)
		if err != nil {
			return fmt.Errorf("invalid integer for %s (%s): %w", envKey, fieldType.Name, err)
		}
		fieldVal.SetInt(parsed)
	default:
		return fmt.Errorf("unsupported config field type %s for %s", fieldVal.Type(), fieldType.Name)
	}

	return nil
}

func parseBool(raw string) (bool, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "true", "1":
		return true, nil
	case "false", "0":
		return false, nil
	default:
		return false, fmt.Errorf("unexpected boolean value %q", raw)
	}
}
