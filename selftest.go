package main

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/risadams/honeycrisp/internal/engine"
	"github.com/risadams/honeycrisp/internal/shell"
)

// The self-test (--selftest) starts the whole app and works it the way a listener would:
// it searches from the panel, plays the first song found, and pauses from the bar. It needs
// the network but no Apple account, because the catalogue can be searched and previewed
// without one. It prints a line per step and exits 0 only if every step passed.
//
// It runs with its own browser profile and settings, muted, and with its windows kept off
// screen, so it can run while the real app is in use.

// reportPrefix marks a page's account of itself among the raw messages the windows post.
const reportPrefix = "hc-report:"

// probeScript reads what a page is showing and posts it back as a raw message. It must not
// load anything into the page: a second copy of the Wails runtime would take over the page's
// events.
const probeScript = `(function () {
  var text = function (sel) { var el = document.querySelector(sel); return el ? el.textContent.trim() : null; };
  window.chrome.webview.postMessage('hc-report:' + JSON.stringify({
    page: document.body.dataset.page || '',
    view: document.body.dataset.view || '',
    theme: document.documentElement.dataset.theme || '',
    error: document.body.dataset.error || '',
    title: text('[data-role=title]'),
    artist: text('[data-role=artist]'),
    songs: document.querySelectorAll('[data-role=song]').length,
    firstSong: text('[data-role=song] [data-role=row-title]'),
    width: Math.ceil(document.documentElement.getBoundingClientRect().width),
    fonts: Array.from(document.fonts).filter(function (f) { return f.status === 'loaded'; })
      .map(function (f) { return f.family.replace(/["']/g, ''); })
      .filter(function (v, i, all) { return all.indexOf(v) === i; }).join(', ')
  }));
})();`

type pageReport struct {
	Page      string `json:"page"`
	View      string `json:"view"`
	Theme     string `json:"theme"`
	Error     string `json:"error"` // the last script error on the page, if any
	Title     string `json:"title"`
	Artist    string `json:"artist"`
	Songs     int    `json:"songs"`
	FirstSong string `json:"firstSong"`
	Width     int    `json:"width"`
	Fonts     string `json:"fonts"` // the bundled fonts the page has actually loaded
}

var reports = struct {
	sync.Mutex
	byPage map[string]pageReport
}{byPage: map[string]pageReport{}}

// takeReport stores a page's account of itself during a self-test.
func takeReport(report string) {
	if len(report) > 4096 {
		return
	}
	var r pageReport
	if json.Unmarshal([]byte(report), &r) != nil || r.Page == "" {
		return
	}
	reports.Lock()
	reports.byPage[r.Page] = r
	reports.Unlock()
}

func runSelftest(d *Desk) int {
	say := func(step string, v any) {
		b, _ := json.Marshal(v)
		fmt.Printf("SELFTEST %s %s\n", step, b)
	}
	fail := func(step string, v any) int {
		say("FAIL "+step, v)
		return 1
	}
	wait := func(limit time.Duration, ok func() bool) bool {
		deadline := time.Now().Add(limit)
		for time.Now().Before(deadline) {
			if ok() {
				return true
			}
			time.Sleep(150 * time.Millisecond)
		}
		return false
	}
	// ask has a page report on itself and waits for a report that satisfies ok.
	ask := func(w *application.WebviewWindow, page string, limit time.Duration, ok func(pageReport) bool) (pageReport, bool) {
		var last pageReport
		good := wait(limit, func() bool {
			w.ExecJS(probeScript)
			time.Sleep(150 * time.Millisecond)
			reports.Lock()
			r, have := reports.byPage[page]
			reports.Unlock()
			last = r
			return have && ok(r)
		})
		return last, good
	}
	js := func(v string) string {
		b, _ := json.Marshal(v)
		return string(b)
	}

	// 1. The player page loads and answers.
	if !wait(60*time.Second, func() bool { return d.eng.State().Stage == engine.StageReady }) {
		return fail("player-ready", d.eng.State())
	}
	ctx := context.Background()
	var probe engine.Probe
	if err := d.eng.Call(ctx, "probe", nil, &probe); err != nil {
		return fail("probe", err.Error())
	}
	say("player", probe)
	if probe.Visibility != "visible" {
		return fail("player-visible", probe.Visibility)
	}
	d.eng.Do("volume", 0)
	if !wait(5*time.Second, func() bool { return d.eng.State().Volume == 0 }) {
		return fail("mute", d.eng.State().Volume)
	}

	// 2. The three pages load, with their fonts.
	d.stage()
	for _, p := range []struct {
		name string
		w    *application.WebviewWindow
	}{{winPanel, d.panel}, {winBar, d.bar}, {winPrefs, d.prefs}} {
		r, ok := ask(p.w, p.name, 20*time.Second, func(r pageReport) bool { return strings.Contains(r.Fonts, "Fraunces") })
		if !ok {
			return fail("page-"+p.name, r)
		}
		say("page-"+p.name, r)
	}

	// 3. The bar is on the taskbar, inside it, and short of the tray icons.
	taskbar, rect, ok := shell.Taskbar()
	if !ok {
		return fail("taskbar", "not found")
	}
	if shell.Busy() {
		// A full-screen app has the screen, and the bar keeps out of its way. That is how it
		// should be, but it leaves nothing to measure here.
		say("bar", "not checked: a full-screen app has the screen, so the bar is staying off the taskbar")
	} else {
		var bar shell.Rect
		if !wait(10*time.Second, func() bool {
			d.mu.Lock()
			bar = d.barRect
			d.mu.Unlock()
			now, _ := shell.WindowRect(hwnd(d.bar))
			return !bar.Empty() && now == bar
		}) {
			return fail("bar-placed", bar)
		}
		tray, _ := shell.TrayArea(taskbar)
		say("bar", map[string]any{"bar": bar, "taskbar": rect, "tray": tray, "dpi": shell.DPI(taskbar), "topmost": shell.ExStyle(hwnd(d.bar))&shell.ExTopmost != 0})
		if bar.Top != rect.Top || bar.Bottom != rect.Bottom || bar.Left < rect.Left || (!tray.Empty() && bar.Right > tray.Left) {
			return fail("bar-inside-taskbar", bar)
		}
	}

	// 4. Search from the panel, the way a listener would: open the tab, type, wait.
	d.panel.ExecJS(`document.querySelector('[data-tab=search]').click();`)
	if _, ok := ask(d.panel, winPanel, 5*time.Second, func(r pageReport) bool { return r.View == "search" }); !ok {
		return fail("search-tab", "the search view did not open")
	}
	d.panel.ExecJS(`(function () {
  var box = document.querySelector('[data-role=search]');
  box.value = ` + js("weather report birdland") + `;
  box.dispatchEvent(new Event('input', { bubbles: true }));
})();`)
	found, ok := ask(d.panel, winPanel, 20*time.Second, func(r pageReport) bool { return r.Songs > 0 })
	if !ok {
		return fail("search-results", found)
	}
	say("search", map[string]any{"songs": found.Songs, "first": found.FirstSong})

	// 5. Play the first song by clicking its row. The panel and the bar should both name it.
	d.panel.ExecJS(`document.querySelector('[data-role=song]').click();`)
	if !wait(30*time.Second, func() bool { s := d.eng.State(); return s.Playing && s.Time > 1.5 }) {
		return fail("playing", d.eng.State())
	}
	playing := d.eng.State()
	say("playing", map[string]any{"title": playing.Item.Title, "artist": playing.Item.Artist, "time": playing.Time, "duration": playing.Duration})
	for _, p := range []struct {
		name string
		w    *application.WebviewWindow
	}{{winPanel, d.panel}, {winBar, d.bar}} {
		r, ok := ask(p.w, p.name, 5*time.Second, func(r pageReport) bool { return r.Title == playing.Item.Title })
		if !ok {
			return fail("shown-on-"+p.name, r)
		}
	}
	say("shown", "the panel and the bar both show the song")
	if link := songLink(playing); !strings.HasPrefix(link, "https://music.apple.com/") {
		return fail("link", link)
	}

	// 6. Playback keeps going with the page out of sight, which is the whole design.
	at := d.eng.State().Time
	time.Sleep(6 * time.Second)
	if now := d.eng.State(); !now.Playing || now.Time < at+4 {
		return fail("keeps-playing", now)
	}
	say("keeps-playing", map[string]any{"from": at, "to": d.eng.State().Time})

	// Hold still for a screenshot while the pages have something to show.
	time.Sleep(d.flags.pause)

	// 7. Pause from the bar's own button.
	d.bar.ExecJS(`document.querySelector('[data-act=toggle]').click();`)
	if !wait(10*time.Second, func() bool { return !d.eng.State().Playing }) {
		return fail("pause-from-bar", d.eng.State())
	}
	say("paused", d.eng.State().Playback)

	// 8. Settings reach every page: switch to the dark theme from the Settings window.
	d.prefs.ExecJS(`document.querySelector('input[name=theme][value=dark]').click();`)
	if r, ok := ask(d.panel, winPanel, 5*time.Second, func(r pageReport) bool { return r.Theme == "dark" }); !ok {
		return fail("theme-reaches-panel", r)
	}
	if got := d.store.Get().Theme; got != "dark" {
		return fail("theme-stored", got)
	}
	say("settings", "a change in Settings reached the panel and the settings file")
	time.Sleep(d.flags.pause)

	// 9. Choosing the tray takes the bar off the taskbar.
	d.prefs.ExecJS(`document.querySelector('input[name=home][value=tray]').click();`)
	if !wait(5*time.Second, func() bool {
		r, _ := shell.WindowRect(hwnd(d.bar))
		return !shell.OnScreen(r)
	}) {
		return fail("tray-mode-hides-bar", "the bar is still on screen")
	}
	say("tray-mode", "the bar left the taskbar")

	fmt.Println("SELFTEST PASS")
	return 0
}
