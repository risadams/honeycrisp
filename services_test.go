package main

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/risadams/honeycrisp/internal/engine"
)

func TestErrorCodeNeverRepeatsTheMessage(t *testing.T) {
	for message, want := range map[string]string{
		"CONTENT_UNAVAILABLE: 'Some Song Title' is not available": "CONTENT_UNAVAILABLE",
		"MEDIA_KEY error while loading":                           "MEDIA_KEY",
		"NotAllowedError: play() failed":                          "NotAllowedError",
		"Request failed with status 403 for My Secret Playlist":   "HTTP 403",
		"the request for Bohemian Rhapsody timed out":             "unclassified",
		"": "unclassified",
	} {
		if got := errorCode(message); got != want {
			t.Errorf("errorCode(%q) = %q, want %q", message, got, want)
		}
	}
}

func TestSongLink(t *testing.T) {
	song := func(catalog, storefront string) engine.State {
		return engine.State{Storefront: storefront, Item: &engine.Track{ID: "i.abc", CatalogID: catalog}}
	}
	if got := songLink(song("170409966", "us")); got != "https://music.apple.com/us/song/170409966" {
		t.Errorf("songLink = %q", got)
	}
	for name, s := range map[string]engine.State{
		"nothing playing":      {Storefront: "us"},
		"an uploaded song":     song("", "us"),
		"a library id":         song("i.abc123", "us"),
		"a hostile id":         song("1/../../evil", "us"),
		"an odd storefront":    song("170409966", "us/../x"),
		"no storefront at all": song("170409966", ""),
	} {
		if got := songLink(s); got != "" {
			t.Errorf("%s: songLink = %q, want none", name, got)
		}
	}
}

func TestCheckID(t *testing.T) {
	for _, id := range []string{"170409966", "p.AbCd123", "i.XyZ-9_0", "pl.u-abc"} {
		if err := checkID(id); err != nil {
			t.Errorf("checkID(%q) = %v, want it accepted", id, err)
		}
	}
	for _, id := range []string{"", "a b", "1/2", "x?y=1", "é", string(make([]byte, 81))} {
		if err := checkID(id); err == nil {
			t.Errorf("checkID(%q) accepted it", id)
		}
	}
}

func TestIsAppleMusic(t *testing.T) {
	for address, want := range map[string]bool{
		"https://music.apple.com/us/new":           true,
		"https://music.apple.com":                  true,
		"http://music.apple.com/us/new":            false,
		"https://music.apple.com.evil.example/":    false,
		"https://evil.example/?music.apple.com":    false,
		"https://idmsa.apple.com/IDMSWebAuth/auth": false,
		"http://wails.localhost/":                  false,
		"":                                         false,
	} {
		if got := isAppleMusic(address); got != want {
			t.Errorf("isAppleMusic(%q) = %t, want %t", address, got, want)
		}
	}
}

func TestMessagesFromOtherPlacesAreDropped(t *testing.T) {
	d := newDesk(flags{}, nil, nil)
	ready := `hc:{"t":"ready"}`
	apple := &application.OriginInfo{Origin: "https://music.apple.com/us/new", TopOrigin: "https://music.apple.com/us/new"}

	d.rawMessage(nil, ready, apple)
	d.rawMessage(fakeWindow{name: winPanel}, ready, apple)
	d.rawMessage(fakeWindow{name: winPlayer}, ready, nil)
	d.rawMessage(fakeWindow{name: winPlayer}, ready, &application.OriginInfo{Origin: "https://evil.example/"})
	d.rawMessage(fakeWindow{name: winPlayer}, ready, &application.OriginInfo{Origin: "https://music.apple.com/", TopOrigin: "https://evil.example/"})
	if got := d.eng.State().Stage; got != engine.StageStarting {
		t.Fatalf("a message from the wrong place was acted on: stage %q", got)
	}

	d.rawMessage(fakeWindow{name: winPlayer}, ready, apple)
	if got := d.eng.State().Stage; got != engine.StageReady {
		t.Fatalf("a message from the Apple Music page was dropped: stage %q", got)
	}
}

func TestMenuLabel(t *testing.T) {
	if got := menuLabel("Simon & Garfunkel", 60); got != "Simon && Garfunkel" {
		t.Errorf("menuLabel = %q", got)
	}
	if got := clipRunes("Für Elise, Bagatelle No. 25", 9); got != "Für Elis…" {
		t.Errorf("clipRunes = %q", got)
	}
	if got := clipRunes("short", 9); got != "short" {
		t.Errorf("clipRunes = %q", got)
	}
}

func TestTrayTextCoversEveryLanguage(t *testing.T) {
	for lang, text := range trayText {
		for key := range trayText["en"] {
			if text[key] == "" {
				t.Errorf("tray text %q is missing in %q", key, lang)
			}
		}
	}
}

// fakeWindow is a window that only knows its name, which is all rawMessage asks of one.
type fakeWindow struct {
	application.Window
	name string
}

func (f fakeWindow) Name() string { return f.name }
