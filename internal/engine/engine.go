// Package engine drives the Apple Music web player that Honeycrisp keeps in a hidden window.
//
// The player page gets bridge.js injected. The bridge posts messages to the app, each one the
// prefix "hc:" followed by JSON, and the app sends work back by running small JavaScript calls
// in the page. This package holds both halves of that protocol and the last known player state.
// It knows nothing about windows: the caller hands it a function that runs JavaScript in the
// player page, and feeds it the raw messages that arrive from that page.
//
// Everything that arrives is treated as untrusted: it comes from a web page.
package engine

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// BridgeScript is the JavaScript to inject into the player page.
//
//go:embed bridge.js
var BridgeScript string

// Prefix marks a message from the bridge.
const Prefix = "hc:"

// maxMessage caps one bridge message. A thousand-track playlist is well under this.
const maxMessage = 4 << 20

// Stages of the player page's life.
const (
	StageStarting = "starting" // nothing heard from the page yet
	StageLoading  = "loading"  // the page is up and waiting for its player
	StageReady    = "ready"    // the player answers
)

// Track is one song, as much of it as the interface shows.
type Track struct {
	ID         string `json:"id"`
	CatalogID  string `json:"catalogId"`
	Title      string `json:"title"`
	Artist     string `json:"artist"`
	Album      string `json:"album"`
	Artwork    string `json:"artwork"`
	DurationMs int    `json:"durationMs"`
}

// State is the player as last reported.
type State struct {
	Stage      string  `json:"stage"`
	Authorized bool    `json:"authorized"`
	Storefront string  `json:"storefront"`
	Playback   string  `json:"playback"`
	Playing    bool    `json:"playing"`
	Time       float64 `json:"time"`     // seconds into the song when the report was made
	Duration   float64 `json:"duration"` // seconds
	Volume     float64 `json:"volume"`   // 0 to 1
	Item       *Track  `json:"item"`
	// QueuePosition and QueueLength say where the song sits in what is queued up.
	QueuePosition int `json:"queuePosition"`
	QueueLength   int `json:"queueLength"`
	// Shuffle says whether the queue plays in a shuffled order.
	Shuffle bool `json:"shuffle"`
	// Favorite says whether the song is one of the listener's favorites. It means nothing
	// until FavoriteKnown is true: the page has to ask Apple first.
	Favorite      bool `json:"favorite"`
	FavoriteKnown bool `json:"favoriteKnown"`
	// Source names what the queue was filled from: a playlist, an album or a station.
	// SourceKind is one of the kinds in Kinds, or "" when a single song was picked.
	Source     string `json:"source"`
	SourceID   string `json:"sourceId"`
	SourceKind string `json:"sourceKind"`
	// At is when this report arrived, in Unix milliseconds, so a clock can run on from Time.
	At int64 `json:"at"`
}

// Playlist is one playlist in the listener's library.
type Playlist struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Artwork string `json:"artwork"`
	// Added is when it joined the library, as Apple writes it: 2024-03-09T18:20:00Z.
	Added string `json:"added"`
	// Mine is false for a playlist the listener saved from Apple Music and cannot edit.
	Mine bool `json:"mine"`
	// Favorites marks the playlist Apple keeps of the listener's favorite songs.
	Favorites bool `json:"favorites"`
}

// The kinds of thing that hold songs and can be played whole. They are Apple's own names.
const (
	KindLibraryPlaylist = "library-playlists"
	KindLibraryAlbum    = "library-albums"
	KindPlaylist        = "playlists"
	KindAlbum           = "albums"
	KindStation         = "stations"
)

// Listable reports whether the songs of a thing of this kind can be listed. A station's
// cannot: it makes them up as it goes.
func Listable(kind string) bool {
	switch kind {
	case KindLibraryPlaylist, KindLibraryAlbum, KindPlaylist, KindAlbum:
		return true
	}
	return false
}

// Playable reports whether kind is one the player can queue whole.
func Playable(kind string) bool { return kind == KindStation || Listable(kind) }

// Item is an album, a playlist or a station on a shelf of suggestions.
type Item struct {
	Kind    string `json:"kind"`
	ID      string `json:"id"`
	Name    string `json:"name"`
	Sub     string `json:"sub"` // the artist of an album, or who put a playlist together
	Artwork string `json:"artwork"`
}

// Shelf is one row of suggestions. Key says which: "picks" for a group of Apple's own
// recommendations, which comes with Apple's Title, or "heavy", "recent", "topAlbums" and
// "topPlaylists", which the interface names itself.
type Shelf struct {
	Key   string `json:"key"`
	Title string `json:"title"`
	Items []Item `json:"items"`
}

// Discover is what Apple suggests to the listener.
type Discover struct {
	Station *Item   `json:"station"` // the listener's own station, when they have one
	Shelves []Shelf `json:"shelves"`
}

// TrackRef points at a song: its id, and its catalogue id when it has one.
type TrackRef struct {
	ID        string `json:"id"`
	CatalogID string `json:"catalogId"`
}

// CleanItem bounds the fields of an item that came from the page. It reports whether the item
// is worth keeping.
func CleanItem(i *Item) bool {
	i.Kind = clip(i.Kind, 20)
	i.ID = clip(i.ID, 80)
	i.Name = clip(i.Name, 300)
	i.Sub = clip(i.Sub, 300)
	i.Artwork = CleanURL(i.Artwork)
	return Playable(i.Kind) && i.ID != "" && i.Name != ""
}

// CleanDiscover bounds everything in a set of suggestions and drops what cannot be shown.
func CleanDiscover(d *Discover) {
	if d.Station != nil && (!CleanItem(d.Station) || d.Station.Kind != KindStation) {
		d.Station = nil
	}
	shelves := []Shelf{}
	for _, s := range d.Shelves {
		if len(shelves) == 12 {
			break
		}
		items := []Item{}
		for _, i := range s.Items {
			if len(items) < 24 && CleanItem(&i) {
				items = append(items, i)
			}
		}
		if len(items) > 0 {
			shelves = append(shelves, Shelf{Key: clip(s.Key, 20), Title: clip(s.Title, 120), Items: items})
		}
	}
	d.Shelves = shelves
}

// Album is one album in search results.
type Album struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Artist  string `json:"artist"`
	Artwork string `json:"artwork"`
}

// Artist is one artist in search results.
type Artist struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Artwork string `json:"artwork"`
}

// SearchResults groups what a catalogue search found.
type SearchResults struct {
	Songs   []Track  `json:"songs"`
	Albums  []Album  `json:"albums"`
	Artists []Artist `json:"artists"`
}

// LyricLine is one line of lyrics. At is its start in seconds, or -1 when the lyrics are not timed.
type LyricLine struct {
	At   float64 `json:"at"`
	Text string  `json:"text"`
}

// Lyrics are the lyrics of the song that was playing when they were asked for.
type Lyrics struct {
	SongID string      `json:"songId"`
	Synced bool        `json:"synced"`
	Lines  []LyricLine `json:"lines"`
}

// Probe describes the player page, for diagnostics.
type Probe struct {
	Href       string `json:"href"`
	MusicKit   string `json:"musicKit"`
	HasAPI     bool   `json:"hasApi"`
	Authorized bool   `json:"authorized"`
	Storefront string `json:"storefront"`
	Visibility string `json:"visibility"`
	Shuffle    bool   `json:"shuffle"`
}

// ErrNotReady is returned when the player page has not finished starting.
var ErrNotReady = errors.New("the player is not ready yet")

type reply struct {
	OK    bool            `json:"ok"`
	Data  json.RawMessage `json:"data"`
	Error string          `json:"error"`
}

// Engine is the app's side of the bridge. Create one with New.
type Engine struct {
	exec func(js string)
	now  func() time.Time

	mu       sync.Mutex
	state    State
	pending  map[string]chan reply
	seq      uint64
	onChange []func(State)
	onError  []func(where, message string)
}

// New returns an Engine that runs JavaScript in the player page through exec.
func New(exec func(js string)) *Engine {
	return &Engine{
		exec:    exec,
		now:     time.Now,
		state:   State{Stage: StageStarting, Playback: "none", Volume: 1, QueuePosition: -1},
		pending: map[string]chan reply{},
	}
}

// State returns the last reported state.
func (e *Engine) State() State {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.state
}

// Reset forgets the page. Call it when the player window has loaded a document, before the
// bridge goes in: whatever was asked of the old page will never be answered.
func (e *Engine) Reset() {
	e.failPending("the player reloaded")
	e.update(func(s *State) {
		*s = State{Stage: StageStarting, Playback: "none", Volume: s.Volume, QueuePosition: -1}
	})
}

// OnChange registers fn to run after every state change. fn runs on the goroutine that fed
// the message in, so it must not block.
func (e *Engine) OnChange(fn func(State)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onChange = append(e.onChange, fn)
}

// OnError registers fn to run when the page reports a problem.
func (e *Engine) OnError(fn func(where, message string)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.onError = append(e.onError, fn)
}

// Do sends a fire-and-forget command such as "play" or "seek". arg may be nil.
func (e *Engine) Do(name string, arg any) {
	js, err := json.Marshal(arg)
	if err != nil {
		return
	}
	e.exec(fmt.Sprintf("window.__honeycrisp&&window.__honeycrisp.cmd(%s,%s)", quote(name), js))
}

// Call asks the page to do some work and decodes the answer into out, which may be nil.
// Without a deadline on ctx it waits up to twenty seconds.
func (e *Engine) Call(ctx context.Context, name string, args any, out any) error {
	js, err := json.Marshal(args)
	if err != nil {
		return err
	}
	if _, ok := ctx.Deadline(); !ok {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, 20*time.Second)
		defer cancel()
	}

	e.mu.Lock()
	if e.state.Stage != StageReady {
		e.mu.Unlock()
		return ErrNotReady
	}
	e.seq++
	id := fmt.Sprintf("r%d", e.seq)
	ch := make(chan reply, 1)
	e.pending[id] = ch
	e.mu.Unlock()

	defer func() {
		e.mu.Lock()
		delete(e.pending, id)
		e.mu.Unlock()
	}()

	// If the bridge is gone (the page reloaded), answer from here so the call does not hang.
	e.exec(fmt.Sprintf(
		"(function(i){if(window.__honeycrisp){window.__honeycrisp.call(i,%s,%s)}else{window.chrome.webview.postMessage(%s+JSON.stringify({t:'res',id:i,ok:false,error:'the player page is not loaded'}))}})(%s)",
		quote(name), js, quote(Prefix), quote(id)))

	select {
	case r := <-ch:
		if !r.OK {
			if r.Error == "" {
				r.Error = "the request failed"
			}
			return errors.New(r.Error)
		}
		if out == nil || len(r.Data) == 0 {
			return nil
		}
		return json.Unmarshal(r.Data, out)
	case <-ctx.Done():
		return fmt.Errorf("%s: %w", name, ctx.Err())
	}
}

// HandleMessage takes one raw message from the player page. It reports whether the message
// was a bridge message; anything else is left for the caller.
func (e *Engine) HandleMessage(raw string) bool {
	if !strings.HasPrefix(raw, Prefix) {
		return false
	}
	if len(raw) > maxMessage {
		return true
	}
	body := []byte(raw[len(Prefix):])

	var head struct {
		T string `json:"t"`
	}
	if json.Unmarshal(body, &head) != nil {
		return true
	}

	switch head.T {
	case "boot":
		// The bridge is in and waiting for the page's player. Messages can arrive out of
		// order, so this never takes a ready player back to loading; Reset does that.
		e.update(func(s *State) {
			if s.Stage == StageStarting {
				s.Stage = StageLoading
			}
		})
	case "ready":
		e.update(func(s *State) { s.Stage = StageReady })
	case "state":
		var in State
		if json.Unmarshal(body, &in) != nil {
			return true
		}
		clean(&in)
		e.update(func(s *State) {
			in.Stage = StageReady
			*s = in
		})
	case "res":
		var msg struct {
			ID string `json:"id"`
			reply
		}
		if json.Unmarshal(body, &msg) != nil {
			return true
		}
		e.mu.Lock()
		ch := e.pending[msg.ID]
		delete(e.pending, msg.ID)
		e.mu.Unlock()
		if ch != nil {
			msg.reply.Error = clip(msg.reply.Error, 300)
			ch <- msg.reply
		}
	case "error":
		var msg struct {
			Where   string `json:"where"`
			Message string `json:"message"`
		}
		if json.Unmarshal(body, &msg) != nil {
			return true
		}
		e.mu.Lock()
		fns := append([]func(string, string){}, e.onError...)
		e.mu.Unlock()
		for _, fn := range fns {
			fn(clip(msg.Where, 40), clip(msg.Message, 300))
		}
	}
	return true
}

func (e *Engine) update(change func(*State)) {
	e.mu.Lock()
	change(&e.state)
	e.state.At = e.now().UnixMilli()
	s := e.state
	fns := append([]func(State){}, e.onChange...)
	e.mu.Unlock()
	for _, fn := range fns {
		fn(s)
	}
}

func (e *Engine) failPending(why string) {
	e.mu.Lock()
	pending := e.pending
	e.pending = map[string]chan reply{}
	e.mu.Unlock()
	for _, ch := range pending {
		ch <- reply{Error: why}
	}
}

// clean bounds everything in a state report from the page.
func clean(s *State) {
	s.Storefront = clip(s.Storefront, 8)
	s.Playback = clip(s.Playback, 20)
	if s.Playback == "" {
		s.Playback = "none"
	}
	s.Time = bound(s.Time, 0, 1e6)
	s.Duration = bound(s.Duration, 0, 1e6)
	s.Volume = bound(s.Volume, 0, 1)
	if s.QueueLength < 0 {
		s.QueueLength = 0
	}
	s.Source = clip(s.Source, 120)
	s.SourceID = clip(s.SourceID, 80)
	s.SourceKind = clip(s.SourceKind, 20)
	if !s.FavoriteKnown {
		s.Favorite = false
	}
	if s.Item != nil {
		CleanTrack(s.Item)
		if s.Item.ID == "" && s.Item.Title == "" {
			s.Item = nil
		}
	}
}

// CleanTrack bounds the fields of a track that came from the page.
func CleanTrack(t *Track) {
	t.ID = clip(t.ID, 80)
	t.CatalogID = clip(t.CatalogID, 80)
	t.Title = clip(t.Title, 300)
	t.Artist = clip(t.Artist, 300)
	t.Album = clip(t.Album, 300)
	t.Artwork = CleanURL(t.Artwork)
	if t.DurationMs < 0 {
		t.DurationMs = 0
	}
}

// CleanURL keeps an https URL of sane length and drops anything else.
func CleanURL(u string) string {
	if len(u) > 600 || !strings.HasPrefix(u, "https://") {
		return ""
	}
	return u
}

func bound(v, lo, hi float64) float64 {
	switch {
	case v != v: // NaN
		return lo
	case v < lo:
		return lo
	case v > hi:
		return hi
	}
	return v
}

// clip cuts s to at most max bytes without splitting a character.
func clip(s string, max int) string {
	if len(s) <= max {
		return s
	}
	for max > 0 && !utf8.RuneStart(s[max]) {
		max--
	}
	return s[:max]
}

// quote renders s as a JavaScript string literal.
func quote(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}
