package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"runtime"
	"strings"
	"time"

	"golang.org/x/sys/windows"

	"github.com/risadams/honeycrisp/internal/engine"
	"github.com/risadams/honeycrisp/internal/settings"
	"github.com/risadams/honeycrisp/internal/shell"
)

// This file is everything the app's own pages (the panel, the bar and Settings) can ask of
// the Go side. Wails generates the TypeScript for these in frontend/bindings.
//
// Every method starts by turning away the Apple Music page, which shares the app's process
// but is not part of the app.

var errNotAllowed = errors.New("not allowed from this window")

// An id from Apple Music: a catalogue number, or a library id such as p.AbCd123 or i.XyZ.
var idPattern = regexp.MustCompile(`^[A-Za-z0-9._-]{1,80}$`)

func checkID(id string) error {
	if !idPattern.MatchString(id) {
		return errors.New("that is not an Apple Music id")
	}
	return nil
}

// ---------- Player ----------

// Player is the music: what is playing, the controls, the library and search.
type Player struct{ desk *Desk }

// State returns the player as it is now. Pages ask once when they load and follow the
// "player" event after that.
func (p *Player) State(ctx context.Context) engine.State {
	if callerIsPlayer(ctx) {
		return engine.State{}
	}
	return p.desk.state()
}

// Toggle plays if paused and pauses if playing.
func (p *Player) Toggle(ctx context.Context) { p.do(ctx, "toggle", nil) }

// Next skips to the next song.
func (p *Player) Next(ctx context.Context) { p.do(ctx, "next", nil) }

// Previous goes back a song.
func (p *Player) Previous(ctx context.Context) { p.do(ctx, "prev", nil) }

// Seek moves to a point in the song, in seconds.
func (p *Player) Seek(ctx context.Context, seconds float64) {
	if seconds >= 0 && seconds < 24*60*60 {
		p.do(ctx, "seek", seconds)
	}
}

// SetVolume sets the volume, from 0 to 1.
func (p *Player) SetVolume(ctx context.Context, volume float64) {
	if volume >= 0 && volume <= 1 {
		p.do(ctx, "volume", volume)
	}
}

func (p *Player) do(ctx context.Context, name string, arg any) {
	if callerIsPlayer(ctx) {
		return
	}
	p.desk.eng.Do(name, arg)
}

// SetShuffle turns shuffled play on or off for what is queued and for what is played next.
func (p *Player) SetShuffle(ctx context.Context, on bool) { p.do(ctx, "shuffle", on) }

// Playlists lists the playlists in the listener's library.
func (p *Player) Playlists(ctx context.Context) ([]engine.Playlist, error) {
	out := []engine.Playlist{}
	if callerIsPlayer(ctx) {
		return out, errNotAllowed
	}
	if err := p.desk.eng.Call(ctx, "playlists", nil, &out); err != nil {
		return []engine.Playlist{}, err
	}
	for i := range out {
		out[i].Artwork = engine.CleanURL(out[i].Artwork)
		if !addedPattern.MatchString(out[i].Added) {
			out[i].Added = ""
		}
	}
	return out, nil
}

// A date as Apple writes it, such as 2024-03-09T18:20:00Z. Only the day is checked.
var addedPattern = regexp.MustCompile(`^[0-9]{4}-[0-9]{2}-[0-9]{2}([T ][0-9:.Z+-]{0,20})?$`)

var (
	errNotListable = errors.New("that cannot be listed")
	errNotPlayable = errors.New("that cannot be played")
	errNotAnOrder  = errors.New("that is not an order")
)

// checkKind turns away a kind whose songs cannot be listed.
func checkKind(kind string) error {
	if !engine.Listable(kind) {
		return errNotListable
	}
	return nil
}

// Tracks lists the songs of a playlist or an album. kind is one of the engine's kinds.
func (p *Player) Tracks(ctx context.Context, kind, id string) ([]engine.Track, error) {
	out := []engine.Track{}
	if callerIsPlayer(ctx) {
		return out, errNotAllowed
	}
	if err := errors.Join(checkKind(kind), checkID(id)); err != nil {
		return out, err
	}
	if err := p.desk.eng.Call(ctx, "tracks", map[string]any{"kind": kind, "id": id}, &out); err != nil {
		return []engine.Track{}, err
	}
	for i := range out {
		engine.CleanTrack(&out[i])
	}
	return out, nil
}

// Count says how many songs a playlist or an album holds, or -1 when Apple does not say.
func (p *Player) Count(ctx context.Context, kind, id string) (int, error) {
	if callerIsPlayer(ctx) {
		return -1, errNotAllowed
	}
	if err := errors.Join(checkKind(kind), checkID(id)); err != nil {
		return -1, err
	}
	n := -1
	if err := p.desk.eng.Call(ctx, "count", map[string]any{"kind": kind, "id": id}, &n); err != nil {
		return -1, err
	}
	if n < -1 || n > 1_000_000 {
		n = -1
	}
	return n, nil
}

// The orders PlayItem can be asked for.
const (
	OrderKeep    = ""        // leave shuffle as it is
	OrderInOrder = "inOrder" // first song to last
	OrderShuffle = "shuffle"
)

// PlayItem plays a playlist, an album or a station. index is the song to start from, or -1
// for the start. order is one of the Order values. name is what to call it while it plays.
func (p *Player) PlayItem(ctx context.Context, kind, id string, index int, order, name string) error {
	if callerIsPlayer(ctx) {
		return errNotAllowed
	}
	if !engine.Playable(kind) {
		return errNotPlayable
	}
	if err := checkID(id); err != nil {
		return err
	}
	if index < 0 || index > 5000 || kind == engine.KindStation {
		index = -1
	}
	args := map[string]any{"kind": kind, "id": id, "index": index, "name": clipRunes(strings.TrimSpace(name), 100)}
	switch order {
	case OrderInOrder:
		args["shuffle"] = false
	case OrderShuffle:
		args["shuffle"] = true
	case OrderKeep:
	default:
		return errNotAnOrder
	}
	return p.desk.eng.Call(ctx, "playItem", args, nil)
}

// Discover returns what Apple suggests: the listener's station and shelves of albums and
// playlists. Parts that could not be fetched are left out.
func (p *Player) Discover(ctx context.Context) (engine.Discover, error) {
	out := engine.Discover{Shelves: []engine.Shelf{}}
	if callerIsPlayer(ctx) {
		return out, errNotAllowed
	}
	var found engine.Discover
	if err := p.desk.eng.Call(ctx, "discover", nil, &found); err != nil {
		return out, err
	}
	engine.CleanDiscover(&found)
	return found, nil
}

// Favorites says which of these songs are favorites. The answer is keyed by song id and
// leaves out any song Apple gave no answer for.
func (p *Player) Favorites(ctx context.Context, tracks []engine.TrackRef) (map[string]bool, error) {
	out := map[string]bool{}
	if callerIsPlayer(ctx) {
		return out, errNotAllowed
	}
	asked := make([]engine.TrackRef, 0, len(tracks))
	for _, t := range tracks {
		if len(asked) == 1000 {
			break
		}
		if checkID(t.ID) != nil || (t.CatalogID != "" && checkID(t.CatalogID) != nil) {
			continue
		}
		asked = append(asked, t)
	}
	if len(asked) == 0 {
		return out, nil
	}
	found := map[string]bool{}
	if err := p.desk.eng.Call(ctx, "favorites", map[string]any{"tracks": asked}, &found); err != nil {
		return out, err
	}
	for _, t := range asked {
		if v, ok := found[t.ID]; ok {
			out[t.ID] = v
		}
	}
	return out, nil
}

// SetFavorite adds a song to the listener's favorites in Apple Music, or takes it out. It
// returns what the song is now.
func (p *Player) SetFavorite(ctx context.Context, id, catalogID string, on bool) (bool, error) {
	if callerIsPlayer(ctx) {
		return false, errNotAllowed
	}
	if err := checkID(id); err != nil {
		return false, err
	}
	if catalogID != "" {
		if err := checkID(catalogID); err != nil {
			return false, err
		}
	}
	var now bool
	err := p.desk.eng.Call(ctx, "setFavorite", map[string]any{"id": id, "catalogId": catalogID, "on": on}, &now)
	return now, err
}

// ToggleFavorite flips whether the song that is playing is a favorite, and returns what it
// is now.
func (p *Player) ToggleFavorite(ctx context.Context) (bool, error) {
	if callerIsPlayer(ctx) {
		return false, errNotAllowed
	}
	s := p.desk.eng.State()
	if s.Item == nil {
		return false, errors.New("nothing is playing")
	}
	return p.SetFavorite(ctx, s.Item.ID, s.Item.CatalogID, !s.Favorite)
}

// Search looks a term up in the Apple Music catalogue.
func (p *Player) Search(ctx context.Context, term string) (engine.SearchResults, error) {
	out := engine.SearchResults{Songs: []engine.Track{}, Albums: []engine.Album{}, Artists: []engine.Artist{}}
	if callerIsPlayer(ctx) {
		return out, errNotAllowed
	}
	term = strings.TrimSpace(term)
	if term == "" {
		return out, nil
	}
	if len(term) > 200 {
		return out, errors.New("that search is too long")
	}
	var found engine.SearchResults
	if err := p.desk.eng.Call(ctx, "search", map[string]any{"term": term}, &found); err != nil {
		return out, err
	}
	for i := range found.Songs {
		engine.CleanTrack(&found.Songs[i])
	}
	for i := range found.Albums {
		found.Albums[i].Artwork = engine.CleanURL(found.Albums[i].Artwork)
	}
	for i := range found.Artists {
		found.Artists[i].Artwork = engine.CleanURL(found.Artists[i].Artwork)
	}
	if found.Songs != nil {
		out.Songs = found.Songs
	}
	if found.Albums != nil {
		out.Albums = found.Albums
	}
	if found.Artists != nil {
		out.Artists = found.Artists
	}
	return out, nil
}

// PlaySong plays one song from the catalogue.
func (p *Player) PlaySong(ctx context.Context, id string) error { return p.play(ctx, "playSong", id) }

// PlayAlbum plays an album from its first song.
func (p *Player) PlayAlbum(ctx context.Context, id string) error {
	return p.play(ctx, "playAlbum", id)
}

// PlayArtist plays an artist's most played songs.
func (p *Player) PlayArtist(ctx context.Context, id string) error {
	return p.play(ctx, "playArtist", id)
}

func (p *Player) play(ctx context.Context, request, id string) error {
	if callerIsPlayer(ctx) {
		return errNotAllowed
	}
	if err := checkID(id); err != nil {
		return err
	}
	return p.desk.eng.Call(ctx, request, map[string]any{"id": id}, nil)
}

// Lyrics returns the lyrics of the song that is playing. Lines is empty when it has none.
func (p *Player) Lyrics(ctx context.Context) (engine.Lyrics, error) {
	out := engine.Lyrics{Lines: []engine.LyricLine{}}
	if callerIsPlayer(ctx) {
		return out, errNotAllowed
	}
	var found engine.Lyrics
	if err := p.desk.eng.Call(ctx, "lyrics", nil, &found); err != nil {
		return out, err
	}
	if found.Lines == nil {
		found.Lines = []engine.LyricLine{}
	}
	return found, nil
}

// SignIn brings Apple's own sign-in page up. See Desk.beginSignIn.
func (p *Player) SignIn(ctx context.Context) {
	if callerIsPlayer(ctx) {
		return
	}
	go p.desk.beginSignIn()
}

// SignOut signs the listener out of Apple Music in this app.
func (p *Player) SignOut(ctx context.Context) { p.do(ctx, "signOut", nil) }

// CopyLink puts a link to the song that is playing on the clipboard. It reports whether
// there was a song to link to.
func (p *Player) CopyLink(ctx context.Context) bool {
	if callerIsPlayer(ctx) {
		return false
	}
	link := songLink(p.desk.eng.State())
	return link != "" && p.desk.app.Clipboard.SetText(link)
}

var (
	storefrontPattern = regexp.MustCompile(`^[a-z]{2}$`)
	cataloguePattern  = regexp.MustCompile(`^[0-9]{1,20}$`)
)

// songLink builds the Apple Music address of the song in s, or "" if it has none: songs the
// listener uploaded themselves are in no catalogue.
func songLink(s engine.State) string {
	if s.Item == nil || !cataloguePattern.MatchString(s.Item.CatalogID) || !storefrontPattern.MatchString(s.Storefront) {
		return ""
	}
	return "https://music.apple.com/" + s.Storefront + "/song/" + s.Item.CatalogID
}

// ---------- Shell ----------

// Shell is the app's windows: opening and closing them, and moving the bar.
type Shell struct{ desk *Desk }

// TogglePanel opens the panel, or closes it if it is open.
func (s *Shell) TogglePanel(ctx context.Context) {
	if !callerIsPlayer(ctx) {
		go s.desk.togglePanel()
	}
}

// HidePanel closes the panel.
func (s *Shell) HidePanel(ctx context.Context) {
	if !callerIsPlayer(ctx) {
		go s.desk.hidePanel()
	}
}

// OpenSettings opens the Settings window.
func (s *Shell) OpenSettings(ctx context.Context) {
	if !callerIsPlayer(ctx) {
		go s.desk.showPrefs()
	}
}

// CloseSettings closes the Settings window and opens the panel: "Back to the player".
func (s *Shell) CloseSettings(ctx context.Context) {
	if callerIsPlayer(ctx) {
		return
	}
	go func() {
		s.desk.prefs.Hide()
		s.desk.showPanel()
	}()
}

// DragBar starts moving the bar along the taskbar. The bar page calls it once the pointer
// has gone down on the bar and moved; the bar then follows the pointer until the button
// comes up.
func (s *Shell) DragBar(ctx context.Context) {
	if !callerIsPlayer(ctx) {
		go s.desk.dragBar()
	}
}

// SetBarWidth tells the app how wide the bar's contents are, in CSS pixels, so the window
// can be made to fit them.
func (s *Shell) SetBarWidth(ctx context.Context, width int) {
	if !callerIsPlayer(ctx) {
		go s.desk.setBarWidth(width)
	}
}

// CopyDiagnostics puts a short report on the clipboard for the listener to paste into a bug
// report. It holds times and error codes, never songs or anything about the account.
func (s *Shell) CopyDiagnostics(ctx context.Context) bool {
	if callerIsPlayer(ctx) {
		return false
	}
	return s.desk.app.Clipboard.SetText(s.desk.diagnostics(ctx))
}

func (d *Desk) diagnostics(ctx context.Context) string {
	var b strings.Builder
	state := d.eng.State()
	prefs := d.store.Get()

	fmt.Fprintf(&b, "%s %s\n", appName, version)
	v := windows.RtlGetVersion()
	fmt.Fprintf(&b, "Windows %d.%d.%d, %s\n", v.MajorVersion, v.MinorVersion, v.BuildNumber, runtime.GOARCH)
	fmt.Fprintf(&b, "Player: %s, playback %s, signed in: %t\n", state.Stage, state.Playback, state.Authorized)

	probeCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	var probe engine.Probe
	if err := d.eng.Call(probeCtx, "probe", nil, &probe); err == nil {
		fmt.Fprintf(&b, "MusicKit: %s, page %s\n", probe.MusicKit, probe.Visibility)
	} else {
		fmt.Fprintf(&b, "MusicKit: no answer\n")
	}

	fmt.Fprintf(&b, "Settings: lives in %s, theme %s, bar %s/%s, language %s\n", prefs.Home, prefs.Theme, prefs.BarSize, prefs.BarView, prefs.Language)
	if taskbar, rect, ok := shell.Taskbar(); ok {
		fmt.Fprintf(&b, "Taskbar: %d by %d at %d,%d, %d dpi\n", rect.Width(), rect.Height(), rect.Left, rect.Top, shell.DPI(taskbar))
	} else {
		fmt.Fprintf(&b, "Taskbar: not found\n")
	}

	d.mu.Lock()
	problems := append([]problem{}, d.problems...)
	d.mu.Unlock()
	if len(problems) == 0 {
		b.WriteString("Problems: none since the app started\n")
	} else {
		b.WriteString("Problems, oldest first:\n")
		for _, p := range problems {
			fmt.Fprintf(&b, "  %s  %s  %s\n", p.at.Format("2006-01-02 15:04:05"), p.where, p.code)
		}
	}
	return b.String()
}

var (
	codePattern   = regexp.MustCompile(`\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b`)
	namePattern   = regexp.MustCompile(`\b[A-Z][A-Za-z]+Error\b`)
	statusPattern = regexp.MustCompile(`\b[45][0-9]{2}\b`)
)

// errorCode boils an error message from the player page down to a code. Messages can quote
// song names; codes cannot, which is what lets Copy diagnostics keep its promise.
func errorCode(message string) string {
	if m := codePattern.FindString(message); m != "" {
		return m
	}
	if m := namePattern.FindString(message); m != "" {
		return m
	}
	if m := statusPattern.FindString(message); m != "" {
		return "HTTP " + m
	}
	return "unclassified"
}

// ---------- Prefs ----------

// Prefs is the listener's settings.
type Prefs struct{ desk *Desk }

// PrefsView is the settings, along with the few things a page needs to draw itself that the
// listener did not choose directly.
type PrefsView struct {
	Settings settings.Settings `json:"settings"`
	// Dark says whether the panel and Settings should be dark: the Theme setting, with
	// "Match Windows" worked out.
	Dark bool `json:"dark"`
	// BarDark says whether the taskbar is dark, and so whether the bar needs light ink.
	BarDark bool `json:"barDark"`
	// Version is the app's version, for the foot of the Settings window.
	Version string `json:"version"`
}

func (d *Desk) prefsView() PrefsView {
	s := d.store.Get()
	return PrefsView{Settings: s, Dark: d.dark(s), BarDark: !shell.TaskbarIsLight(), Version: version}
}

// Get returns the settings. Pages ask once when they load and follow the "settings" event
// after that.
func (p *Prefs) Get(ctx context.Context) PrefsView {
	if callerIsPlayer(ctx) {
		return PrefsView{}
	}
	return p.desk.prefsView()
}

// Set stores new settings and returns them as stored.
func (p *Prefs) Set(ctx context.Context, next settings.Settings) (PrefsView, error) {
	d := p.desk
	if callerIsPlayer(ctx) {
		return PrefsView{}, errNotAllowed
	}
	now := d.store.Get()
	// Where the bar sits is set by dragging it, not by the Settings window.
	next.BarOffset = now.BarOffset

	var failed error
	if next.Startup != now.Startup && !d.flags.selftest {
		if next.Startup {
			failed = d.app.Autostart.Enable()
		} else {
			failed = d.app.Autostart.Disable()
		}
		if failed != nil {
			d.log.Warn("the startup entry could not be changed", "err", failed)
			next.Startup = now.Startup
		}
	}
	if _, err := d.store.Set(next); err != nil {
		d.log.Warn("the settings could not be saved", "err", err)
		if failed == nil {
			failed = err
		}
	}
	return d.prefsView(), failed
}

// ---------- logging ----------

// quiet lets through only warnings and errors. It is given to Wails, which otherwise logs
// every call and every event.
type quiet struct{ slog.Handler }

func (q quiet) Enabled(ctx context.Context, level slog.Level) bool {
	return level >= slog.LevelWarn && q.Handler.Enabled(ctx, level)
}

func (q quiet) WithAttrs(attrs []slog.Attr) slog.Handler { return quiet{q.Handler.WithAttrs(attrs)} }

func (q quiet) WithGroup(name string) slog.Handler { return quiet{q.Handler.WithGroup(name)} }
