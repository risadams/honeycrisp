package main

import (
	"context"
	"errors"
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

// fromPlayer is a call as it would arrive from the Apple Music page itself.
func fromPlayer() context.Context {
	return context.WithValue(context.Background(), application.WindowKey, application.Window(fakeWindow{name: winPlayer}))
}

// The Apple Music page is not Honeycrisp's own, so it may not drive the app, least of all
// change the listener's favorites.
func TestThePlayerPageCannotUseTheLibrary(t *testing.T) {
	p := &Player{desk: newDesk(flags{}, nil, nil)}
	ctx := fromPlayer()
	calls := map[string]func() error{
		"Playlists":      func() error { _, err := p.Playlists(ctx); return err },
		"Tracks":         func() error { _, err := p.Tracks(ctx, engine.KindAlbum, "1"); return err },
		"Count":          func() error { _, err := p.Count(ctx, engine.KindAlbum, "1"); return err },
		"PlayItem":       func() error { return p.PlayItem(ctx, engine.KindAlbum, "1", -1, OrderKeep, "") },
		"Discover":       func() error { _, err := p.Discover(ctx); return err },
		"Favorites":      func() error { _, err := p.Favorites(ctx, []engine.TrackRef{{ID: "1"}}); return err },
		"SetFavorite":    func() error { _, err := p.SetFavorite(ctx, "1", "1", true); return err },
		"ToggleFavorite": func() error { _, err := p.ToggleFavorite(ctx); return err },
	}
	for name, call := range calls {
		if err := call(); !errors.Is(err, errNotAllowed) {
			t.Errorf("%s from the player page: %v, want it turned away", name, err)
		}
	}
}

func TestPlayItemChecksWhatItIsAsked(t *testing.T) {
	p := &Player{desk: newDesk(flags{}, nil, nil)}
	ctx := context.Background()
	for _, c := range []struct {
		kind, id, order string
		want            error
	}{
		{"artists", "1", OrderKeep, errNotPlayable},
		{"", "1", OrderKeep, errNotPlayable},
		{engine.KindAlbum, "1", "backwards", errNotAnOrder},
	} {
		if err := p.PlayItem(ctx, c.kind, c.id, -1, c.order, ""); !errors.Is(err, c.want) {
			t.Errorf("PlayItem(%q, %q, order %q) = %v, want %v", c.kind, c.id, c.order, err, c.want)
		}
	}
	if err := p.PlayItem(ctx, engine.KindPlaylist, "pl/../x", -1, OrderShuffle, ""); err == nil {
		t.Error("PlayItem took an id that is not an id")
	}
}

// A station makes its songs up as it goes, so there is nothing to list or count.
func TestAStationCannotBeListed(t *testing.T) {
	p := &Player{desk: newDesk(flags{}, nil, nil)}
	ctx := context.Background()
	if _, err := p.Tracks(ctx, engine.KindStation, "ra.123"); !errors.Is(err, errNotListable) {
		t.Errorf("Tracks of a station: %v, want %v", err, errNotListable)
	}
	if n, err := p.Count(ctx, engine.KindStation, "ra.123"); !errors.Is(err, errNotListable) || n != -1 {
		t.Errorf("Count of a station = %d, %v, want -1 and %v", n, err, errNotListable)
	}
}

// With nothing worth asking about, the page is not asked.
func TestFavoritesDropsWhatIsNotAnID(t *testing.T) {
	p := &Player{desk: newDesk(flags{}, nil, nil)}
	got, err := p.Favorites(context.Background(), []engine.TrackRef{{ID: ""}, {ID: "a b"}, {ID: "1", CatalogID: "x?y"}})
	if err != nil || len(got) != 0 {
		t.Errorf("Favorites = %v, %v, want nothing and no error", got, err)
	}
}

func TestSetFavoriteChecksItsIDs(t *testing.T) {
	p := &Player{desk: newDesk(flags{}, nil, nil)}
	ctx := context.Background()
	if _, err := p.SetFavorite(ctx, "a b", "", true); err == nil {
		t.Error("SetFavorite took a song id that is not an id")
	}
	if _, err := p.SetFavorite(ctx, "i.abc", "1/2", true); err == nil {
		t.Error("SetFavorite took a catalogue id that is not an id")
	}
	if _, err := p.ToggleFavorite(ctx); err == nil {
		t.Error("ToggleFavorite did something with nothing playing")
	}
}

func TestAddedPattern(t *testing.T) {
	for _, v := range []string{"2024-03-09T18:20:00Z", "2019-11-30", "2024-03-09T18:20:00.123Z"} {
		if !addedPattern.MatchString(v) {
			t.Errorf("%q was not taken as a date", v)
		}
	}
	for _, v := range []string{"", "yesterday", "2024-03-09<script>", "2024-3-9"} {
		if addedPattern.MatchString(v) {
			t.Errorf("%q was taken as a date", v)
		}
	}
}
