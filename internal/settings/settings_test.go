package settings

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDefaultsAreValid(t *testing.T) {
	if d := Defaults(); Normalize(d) != d {
		t.Fatalf("Normalize changed the defaults: %+v", Normalize(d))
	}
}

func TestNormalizeReplacesWhatItDoesNotKnow(t *testing.T) {
	got := Normalize(Settings{Home: "desktop", Theme: "neon", Accent: "", BarSize: "xl", BarView: "tiny", Language: "de", BarOffset: -40})
	want := Defaults()
	want.Buttons = Buttons{} // every button switched off is a valid choice
	if got != want {
		t.Fatalf("Normalize = %+v, want %+v", got, want)
	}
	if got := Normalize(Settings{BarOffset: MaxBarOffset + 1}).BarOffset; got != MaxBarOffset {
		t.Fatalf("BarOffset = %d, want it held at %d", got, MaxBarOffset)
	}
}

func TestNormalizeKeepsValidChoices(t *testing.T) {
	in := Settings{Home: "tray", Theme: "system", Accent: "plum", BarSize: "l", BarView: "cover", Language: "fr", Startup: true, BarOffset: 120, Buttons: Buttons{CopyLink: true}}
	if got := Normalize(in); got != in {
		t.Fatalf("Normalize changed valid settings: %+v", got)
	}
}

func TestOpenWithNoFileGivesDefaults(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "none", "settings.json"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	if s.Get() != Defaults() {
		t.Fatalf("Get = %+v, want the defaults", s.Get())
	}
}

func TestSetSavesAndOpenReadsBack(t *testing.T) {
	path := filepath.Join(t.TempDir(), "deep", "settings.json")
	s, _ := Open(path)

	next := s.Get()
	next.Home, next.Theme, next.Language, next.BarOffset = "tray", "dark", "es", 300
	next.Buttons.CopyLink = true
	stored, err := s.Set(next)
	if err != nil {
		t.Fatalf("Set: %v", err)
	}
	if stored != next {
		t.Fatalf("Set stored %+v, want %+v", stored, next)
	}
	if _, err := os.Stat(path + ".tmp"); !os.IsNotExist(err) {
		t.Errorf("the temporary file was left behind (%v)", err)
	}

	again, err := Open(path)
	if err != nil {
		t.Fatalf("Open again: %v", err)
	}
	if again.Get() != next {
		t.Fatalf("read back %+v, want %+v", again.Get(), next)
	}
}

func TestSetNormalizes(t *testing.T) {
	s, _ := Open(filepath.Join(t.TempDir(), "settings.json"))
	stored, _ := s.Set(Settings{Home: "nowhere", Theme: "dark"})
	if stored.Home != "bar" || stored.Theme != "dark" {
		t.Fatalf("stored %+v: want the bad value replaced and the good one kept", stored)
	}
}

func TestOnChangeFiresOnlyOnAChange(t *testing.T) {
	s, _ := Open(filepath.Join(t.TempDir(), "settings.json"))
	calls := 0
	s.OnChange(func(Settings) { calls++ })

	s.Set(s.Get())
	if calls != 0 {
		t.Fatalf("OnChange fired %d times for settings that did not change", calls)
	}
	s.Update(func(v *Settings) { v.Accent = "teal" })
	if calls != 1 {
		t.Fatalf("OnChange fired %d times for one change", calls)
	}
	if s.Get().Accent != "teal" {
		t.Fatalf("Update did not apply: %+v", s.Get())
	}
}

func TestABrokenFileGivesDefaultsAndAnError(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if err := os.WriteFile(path, []byte("{ not json"), 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := Open(path)
	if err == nil {
		t.Fatal("Open gave no error for a file that is not JSON")
	}
	if s == nil || s.Get() != Defaults() {
		t.Fatal("Open did not fall back to the defaults")
	}
}

// A file written before a setting existed must not turn that setting off.
func TestAnOlderFileKeepsDefaultsForWhatItLacks(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if err := os.WriteFile(path, []byte(`{"theme":"dark","unknownFromTheFuture":true}`), 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	got := s.Get()
	if got.Theme != "dark" {
		t.Errorf("theme = %q, want the file's value", got.Theme)
	}
	if !got.Buttons.Play || got.Home != "bar" || got.Language != "en" {
		t.Errorf("missing fields lost their defaults: %+v", got)
	}
}

// The favorite button came after the others. A file that lists the older buttons must not
// switch it off.
func TestAnOlderFileKeepsTheDefaultForANewButton(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if err := os.WriteFile(path, []byte(`{"buttons":{"previous":true,"play":true,"next":false,"copyLink":true}}`), 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := Open(path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	got := s.Get().Buttons
	if want := (Buttons{Previous: true, Play: true, Next: false, CopyLink: true, Favorite: true}); got != want {
		t.Errorf("buttons = %+v, want %+v", got, want)
	}
}
