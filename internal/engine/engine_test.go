package engine

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"
)

// page stands in for the player page: it records the JavaScript the engine would have run.
type page struct {
	mu  sync.Mutex
	ran []string
}

func (p *page) exec(js string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.ran = append(p.ran, js)
}

func (p *page) last() string {
	p.mu.Lock()
	defer p.mu.Unlock()
	if len(p.ran) == 0 {
		return ""
	}
	return p.ran[len(p.ran)-1]
}

func ready(t *testing.T) (*Engine, *page) {
	t.Helper()
	p := &page{}
	e := New(p.exec)
	e.HandleMessage(`hc:{"t":"boot"}`)
	e.HandleMessage(`hc:{"t":"ready"}`)
	if got := e.State().Stage; got != StageReady {
		t.Fatalf("stage after boot and ready = %q, want %q", got, StageReady)
	}
	return e, p
}

func TestStagesFollowThePage(t *testing.T) {
	e := New(func(string) {})
	if got := e.State().Stage; got != StageStarting {
		t.Fatalf("a new engine is %q, want %q", got, StageStarting)
	}
	e.HandleMessage(`hc:{"t":"boot"}`)
	if got := e.State().Stage; got != StageLoading {
		t.Fatalf("after boot: %q, want %q", got, StageLoading)
	}
	e.HandleMessage(`hc:{"t":"ready"}`)
	if got := e.State().Stage; got != StageReady {
		t.Fatalf("after ready: %q, want %q", got, StageReady)
	}
}

// Messages are handled on separate goroutines, so a boot can be processed after the ready
// that followed it. It must not take the player back to loading.
func TestLateBootDoesNotUndoReady(t *testing.T) {
	e, _ := ready(t)
	e.HandleMessage(`hc:{"t":"boot"}`)
	if got := e.State().Stage; got != StageReady {
		t.Fatalf("stage after a late boot = %q, want %q", got, StageReady)
	}
}

func TestResetForgetsThePage(t *testing.T) {
	e, _ := ready(t)
	e.HandleMessage(`hc:{"t":"state","volume":0.3,"playing":true,"item":{"id":"1","title":"Song"}}`)

	failed := make(chan error, 1)
	go func() { failed <- e.Call(context.Background(), "search", nil, nil) }()
	waitFor(t, func() bool { e.mu.Lock(); defer e.mu.Unlock(); return len(e.pending) == 1 })

	e.Reset()
	s := e.State()
	if s.Stage != StageStarting || s.Playing || s.Item != nil {
		t.Fatalf("after Reset: %+v, want a blank starting state", s)
	}
	if s.Volume != 0.3 {
		t.Fatalf("Reset changed the volume to %v; it should be kept for the interface", s.Volume)
	}
	select {
	case err := <-failed:
		if err == nil {
			t.Fatal("a call in flight when the page reloaded returned no error")
		}
	case <-time.After(2 * time.Second):
		t.Fatal("a call in flight when the page reloaded was left hanging")
	}
}

func TestStateIsCleaned(t *testing.T) {
	e, _ := ready(t)
	long := strings.Repeat("x", 1000)
	e.HandleMessage(`hc:{"t":"state","authorized":true,"storefront":"us","playback":"playing","playing":true,` +
		`"time":-5,"duration":1e12,"volume":7,"queueLength":-3,` +
		`"item":{"id":"42","title":"` + long + `","artist":"A","artwork":"javascript:alert(1)","durationMs":-1}}`)

	s := e.State()
	if s.Time != 0 || s.Duration != 1e6 || s.Volume != 1 || s.QueueLength != 0 {
		t.Errorf("numbers not bounded: time=%v duration=%v volume=%v queueLength=%v", s.Time, s.Duration, s.Volume, s.QueueLength)
	}
	if s.Item == nil {
		t.Fatal("the song was dropped")
	}
	if len(s.Item.Title) != 300 {
		t.Errorf("title length = %d, want it cut to 300", len(s.Item.Title))
	}
	if s.Item.Artwork != "" {
		t.Errorf("artwork %q kept; only https addresses may pass", s.Item.Artwork)
	}
	if s.Item.DurationMs != 0 {
		t.Errorf("durationMs = %d, want 0", s.Item.DurationMs)
	}
	if s.At == 0 {
		t.Error("the report was not timestamped")
	}
}

func TestAnEmptySongIsNoSong(t *testing.T) {
	e, _ := ready(t)
	e.HandleMessage(`hc:{"t":"state","item":{"id":"","title":""}}`)
	if e.State().Item != nil {
		t.Fatal("a song with no id and no title was kept")
	}
}

func TestCleanURL(t *testing.T) {
	for in, want := range map[string]string{
		"https://is1-ssl.mzstatic.com/a.jpg":       "https://is1-ssl.mzstatic.com/a.jpg",
		"http://is1-ssl.mzstatic.com/a.jpg":        "",
		"javascript:alert(1)":                      "",
		"data:image/png;base64,AAAA":               "",
		"":                                         "",
		"https://x/" + strings.Repeat("a", 600):    "",
		" https://is1-ssl.mzstatic.com/spaced.jpg": "",
	} {
		if got := CleanURL(in); got != want {
			t.Errorf("CleanURL(%.40q) = %q, want %q", in, got, want)
		}
	}
}

func TestMessagesThatAreNotTheBridgesAreLeftAlone(t *testing.T) {
	e := New(func(string) {})
	if e.HandleMessage("wails:runtime:ready") {
		t.Error("a message without the prefix was claimed")
	}
	if !e.HandleMessage("hc:not json") {
		t.Error("a prefixed message was not claimed")
	}
	if got := e.State().Stage; got != StageStarting {
		t.Errorf("a malformed message changed the stage to %q", got)
	}
	// Too big to be anything the bridge sends: claimed, and ignored.
	e.HandleMessage(`hc:{"t":"ready","pad":"` + strings.Repeat("x", maxMessage) + `"}`)
	if got := e.State().Stage; got != StageStarting {
		t.Errorf("an oversized message was acted on: stage %q", got)
	}
}

func TestCallNeedsAReadyPlayer(t *testing.T) {
	e := New(func(string) { t.Error("JavaScript was run before the player was ready") })
	if err := e.Call(context.Background(), "search", nil, nil); !errors.Is(err, ErrNotReady) {
		t.Fatalf("Call before ready = %v, want ErrNotReady", err)
	}
}

func TestCallGetsItsAnswer(t *testing.T) {
	e, p := ready(t)
	var got SearchResults
	done := make(chan error, 1)
	go func() { done <- e.Call(context.Background(), "search", map[string]any{"term": `it's "quoted"`}, &got) }()

	waitFor(t, func() bool { return strings.Contains(p.last(), ".call(") })
	js := p.last()
	if !strings.Contains(js, `"search"`) || !strings.Contains(js, `"r1"`) {
		t.Fatalf("the request was not sent as expected: %s", js)
	}
	// The term travels as JSON, so its quotes cannot end the script early.
	if !strings.Contains(js, `{"term":"it's \"quoted\""}`) {
		t.Fatalf("the arguments were not encoded as JSON: %s", js)
	}

	e.HandleMessage(`hc:{"t":"res","id":"nobody","ok":true,"data":{"songs":[{"id":"9"}]}}`)
	e.HandleMessage(`hc:{"t":"res","id":"r1","ok":true,"data":{"songs":[{"id":"1","title":"Birdland"}]}}`)
	if err := <-done; err != nil {
		t.Fatalf("Call: %v", err)
	}
	if len(got.Songs) != 1 || got.Songs[0].Title != "Birdland" {
		t.Fatalf("answer = %+v", got)
	}
}

func TestCallReportsThePagesError(t *testing.T) {
	e, p := ready(t)
	done := make(chan error, 1)
	go func() { done <- e.Call(context.Background(), "playSong", map[string]any{"id": "1"}, nil) }()
	waitFor(t, func() bool { return strings.Contains(p.last(), ".call(") })

	e.HandleMessage(`hc:{"t":"res","id":"r1","ok":false,"error":"CONTENT_UNAVAILABLE"}`)
	if err := <-done; err == nil || err.Error() != "CONTENT_UNAVAILABLE" {
		t.Fatalf("Call = %v, want the page's error", err)
	}
}

func TestCallGivesUp(t *testing.T) {
	e, _ := ready(t)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Millisecond)
	defer cancel()
	if err := e.Call(ctx, "search", nil, nil); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("Call with no answer = %v, want a deadline error", err)
	}
	e.mu.Lock()
	left := len(e.pending)
	e.mu.Unlock()
	if left != 0 {
		t.Fatalf("%d abandoned calls still waiting", left)
	}
}

func TestDoSendsACommand(t *testing.T) {
	e, p := ready(t)
	e.Do("seek", 12.5)
	if js := p.last(); !strings.Contains(js, `cmd("seek",12.5)`) {
		t.Fatalf("Do ran %q", js)
	}
	e.Do("pause", nil)
	if js := p.last(); !strings.Contains(js, `cmd("pause",null)`) {
		t.Fatalf("Do ran %q", js)
	}
}

func TestListenersHearChangesAndErrors(t *testing.T) {
	e, _ := ready(t)
	var changes []State
	e.OnChange(func(s State) { changes = append(changes, s) })
	var where, message string
	e.OnError(func(w, m string) { where, message = w, m })

	e.HandleMessage(`hc:{"t":"state","playing":true,"volume":0.5}`)
	if len(changes) != 1 || !changes[0].Playing {
		t.Fatalf("changes heard: %+v", changes)
	}
	e.HandleMessage(`hc:{"t":"error","where":"play","message":"` + strings.Repeat("m", 900) + `"}`)
	if where != "play" || len(message) != 300 {
		t.Fatalf("error heard: where=%q, message of %d bytes (want 300)", where, len(message))
	}
}

func TestClipKeepsCharactersWhole(t *testing.T) {
	if got := clip("héllo", 2); got != "h" {
		t.Errorf(`clip("héllo", 2) = %q, want "h": the é must not be split`, got)
	}
	if got := clip("abc", 10); got != "abc" {
		t.Errorf("clip left a short string as %q", got)
	}
}

func waitFor(t *testing.T, ok func() bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !ok() {
		if time.Now().After(deadline) {
			t.Fatal("timed out waiting")
		}
		time.Sleep(time.Millisecond)
	}
}
