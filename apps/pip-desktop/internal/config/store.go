package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	"average.dev/apps/pip-desktop/internal/pip"
)

const (
	appDirName     = "PeekBox"
	settingsFile   = "settings.json"
	configDirPerm  = 0o750
	configFilePerm = 0o600
)

// Store provides thread-safe persistence for PipSettings.
type Store struct {
	mu       sync.RWMutex
	filePath string
	settings pip.PipSettings
}

// DefaultStorePath resolves the OS user config directory path for PeekBox/settings.json.
func DefaultStorePath() (string, error) {
	baseDir, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("resolve user config dir: %w", err)
	}
	return filepath.Join(baseDir, appDirName, settingsFile), nil
}

// NewStore loads existing settings from filePath or initializes defaults if absent.
func NewStore(filePath string) (*Store, error) {
	store := &Store{
		filePath: filePath,
		settings: DefaultSettings(),
	}
	if err := store.load(); err != nil {
		return nil, err
	}
	return store, nil
}

// Get returns a copy of the current settings.
func (s *Store) Get() pip.PipSettings {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.settings
}

// Update replaces settings after clamping values and persists them to disk.
func (s *Store) Update(next pip.PipSettings) (pip.PipSettings, error) {
	normalized := NormalizeSettings(next)

	s.mu.Lock()
	defer s.mu.Unlock()
	s.settings = normalized
	if err := s.saveLocked(); err != nil {
		return s.settings, err
	}
	return s.settings, nil
}

// ApplyPatch merges non-nil fields from patch onto current settings and persists them.
func (s *Store) ApplyPatch(patch pip.SettingsPatch) (pip.PipSettings, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	merged := mergeSettings(s.settings, patch)
	normalized := NormalizeSettings(merged)
	s.settings = normalized
	if err := s.saveLocked(); err != nil {
		return s.settings, err
	}
	return s.settings, nil
}

func (s *Store) load() error {
	data, err := os.ReadFile(s.filePath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("read settings file %q: %w", s.filePath, err)
	}

	loaded := DefaultSettings()
	if err := json.Unmarshal(data, &loaded); err != nil {
		return fmt.Errorf("decode settings file %q: %w", s.filePath, err)
	}
	applyLegacySettingsMigration(data, &loaded)
	s.settings = NormalizeSettings(loaded)
	return nil
}

func applyLegacySettingsMigration(data []byte, loaded *pip.PipSettings) {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return
	}
	if _, hasExcludeTitlebar := raw["excludeTitlebar"]; hasExcludeTitlebar {
		return
	}
	if legacyRaw, hasClientArea := raw["clientAreaOnly"]; hasClientArea {
		var legacyVal bool
		if err := json.Unmarshal(legacyRaw, &legacyVal); err == nil {
			loaded.ExcludeTitlebar = legacyVal
		}
	}
}

func (s *Store) saveLocked() error {
	dir := filepath.Dir(s.filePath)
	if err := os.MkdirAll(dir, configDirPerm); err != nil {
		return fmt.Errorf("create settings directory %q: %w", dir, err)
	}

	encoded, err := json.MarshalIndent(s.settings, "", "  ")
	if err != nil {
		return fmt.Errorf("encode settings json: %w", err)
	}

	tmpFile, err := os.CreateTemp(dir, "settings-*.tmp")
	if err != nil {
		return fmt.Errorf("create temp settings file: %w", err)
	}
	tmpPath := tmpFile.Name()
	cleanupTemp := true
	defer func() {
		if cleanupTemp {
			_ = os.Remove(tmpPath)
		}
	}()

	if _, err := tmpFile.Write(encoded); err != nil {
		_ = tmpFile.Close()
		return fmt.Errorf("write temp settings file: %w", err)
	}
	if err := tmpFile.Chmod(configFilePerm); err != nil {
		_ = tmpFile.Close()
		return fmt.Errorf("chmod temp settings file: %w", err)
	}
	if err := tmpFile.Close(); err != nil {
		return fmt.Errorf("close temp settings file: %w", err)
	}
	if err := os.Rename(tmpPath, s.filePath); err != nil {
		return fmt.Errorf("replace settings file %q: %w", s.filePath, err)
	}

	cleanupTemp = false
	return nil
}
