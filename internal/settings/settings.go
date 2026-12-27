// Package settings holds what the listener has chosen in the Settings window, and keeps it in
// a JSON file.
package settings

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"sync"
)

// Settings is everything the Settings window can change, plus where the bar was dragged to.
type Settings struct {
	Home     string  `json:"home"`     // "bar": cover and song on the taskbar. "tray": only the tray icon.
	Theme    string  `json:"theme"`    // "light", "dark" or "system"
	Accent   string  `json:"accent"`   // "rose", "teal", "plum" or "sepia"
	BarSize  string  `json:"barSize"`  // "s", "m" or "l"
	BarView  string  `json:"barView"`  // "full" or "cover"
	Buttons  Buttons `json:"buttons"`  // which controls show when the pointer is over the bar
	Language string  `json:"language"` // "en", "fr" or "es"
	Startup  bool    `json:"startup"`  // start with Windows
	// BarOffset is how far the bar's right edge sits from the tray area, in 96 dpi pixels.
	BarOffset int `json:"barOffset"`
}

// Buttons are the bar's hover controls.
type Buttons struct {
	Previous bool `json:"previous"`
	Play     bool `json:"play"`
	Next     bool `json:"next"`
	CopyLink bool `json:"copyLink"`
	Favorite bool `json:"favorite"`
}

// Defaults are the settings of a fresh install.
func Defaults() Settings {
	return Settings{
		Home:     "bar",
		Theme:    "light",
		Accent:   "rose",
		BarSize:  "m",
		BarView:  "full",
		Buttons:  Buttons{Previous: true, Play: true, Next: true, Favorite: true},
		Language: "en",
	}
}

// MaxBarOffset bounds BarOffset. The real limit depends on the taskbar and is applied when
// the bar is placed.
const MaxBarOffset = 10000

// Normalize replaces any value it does not know with the default, so a hand-edited or older
// file can never put the app in a state the interface has no control for.
func Normalize(s Settings) Settings {
	d := Defaults()
	s.Home = oneOf(s.Home, d.Home, "bar", "tray")
	s.Theme = oneOf(s.Theme, d.Theme, "light", "dark", "system")
	s.Accent = oneOf(s.Accent, d.Accent, "rose", "teal", "plum", "sepia")
	s.BarSize = oneOf(s.BarSize, d.BarSize, "s", "m", "l")
	s.BarView = oneOf(s.BarView, d.BarView, "full", "cover")
	s.Language = oneOf(s.Language, d.Language, "en", "fr", "es")
	if s.BarOffset < 0 {
		s.BarOffset = 0
	}
	if s.BarOffset > MaxBarOffset {
		s.BarOffset = MaxBarOffset
	}
	return s
}

func oneOf(v, fallback string, allowed ...string) string {
	if slices.Contains(allowed, v) {
		return v
	}
	return fallback
}

// Store keeps the current settings in memory and on disk.
type Store struct {
	path string

	mu       sync.Mutex
	current  Settings
	onChange []func(Settings)
}

// Open reads the settings file at path. A missing file gives the defaults. A file that cannot
// be read or parsed also gives the defaults, along with the error, so the app can still start.
func Open(path string) (*Store, error) {
	s := &Store{path: path, current: Defaults()}
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return s, nil
	}
	if err != nil {
		return s, err
	}
	// Start from the defaults so a field added in a later version keeps its default.
	loaded := Defaults()
	if err := json.Unmarshal(data, &loaded); err != nil {
		return s, err
	}
	s.current = Normalize(loaded)
	return s, nil
}

// Get returns the current settings.
func (s *Store) Get() Settings {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.current
}

// OnChange registers fn to run after the settings change.
func (s *Store) OnChange(fn func(Settings)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.onChange = append(s.onChange, fn)
}

// Set normalizes next, saves it and tells the listeners. It returns what was stored. If the
// file cannot be written the new settings still apply for this run, and the error is returned.
func (s *Store) Set(next Settings) (Settings, error) {
	next = Normalize(next)

	s.mu.Lock()
	if next == s.current {
		s.mu.Unlock()
		return next, nil
	}
	s.current = next
	fns := append([]func(Settings){}, s.onChange...)
	err := s.save(next)
	s.mu.Unlock()

	for _, fn := range fns {
		fn(next)
	}
	return next, err
}

// Update changes the settings through fn and stores the result.
func (s *Store) Update(fn func(*Settings)) (Settings, error) {
	next := s.Get()
	fn(&next)
	return s.Set(next)
}

// save writes to a temporary file first, so a crash mid-write cannot leave half a file.
func (s *Store) save(v Settings) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(s.path), 0o755); err != nil {
		return err
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, append(data, '\n'), 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, s.path)
}
