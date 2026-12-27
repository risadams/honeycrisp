package main

import (
	"context"
	"log/slog"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/risadams/honeycrisp/internal/engine"
	"github.com/risadams/honeycrisp/internal/settings"
	"github.com/risadams/honeycrisp/internal/shell"
)

const (
	playerURL = "https://music.apple.com/"

	// Window sizes, in 96 dpi pixels.
	panelWidth, panelHeight   = 400, 720
	prefsWidth, prefsHeight   = 760, 900
	playerWidth, playerHeight = 1100, 760
	barStartWidth             = 354

	// edge is the space left between a window and what it sits against, in 96 dpi pixels.
	edge = 8

	// parked is where a window waits while it is not on screen. The player window lives
	// there: a hidden WebView2 window stops loading audio, one that is merely somewhere
	// else carries on.
	parked = -20000

	// The names the windows go by. The frontend and the message handler know these too.
	winPlayer = "player"
	winPanel  = "panel"
	winBar    = "bar"
	winPrefs  = "settings"
)

// Desk owns the windows and the tray icon, and decides where everything goes.
type Desk struct {
	flags flags
	log   *slog.Logger
	store *settings.Store
	eng   *engine.Engine
	app   *application.App

	player *application.WebviewWindow // the Apple Music page
	panel  *application.WebviewWindow // the flyout with playlists, lyrics and search
	bar    *application.WebviewWindow // cover and song, on the taskbar
	prefs  *application.WebviewWindow // the Settings window
	tray   *trayIcon

	mu          sync.Mutex
	signingIn   bool // the Apple Music page is on screen for the listener to sign in
	panelOpen   bool
	panelClosed time.Time  // when the panel last went away, to tell a second click from a first
	panelOver   uintptr    // the window that had the foreground when the panel opened
	barWidth    int        // what the bar page says it needs, in 96 dpi pixels
	barRect     shell.Rect // where the bar is; empty while it is parked
	dragging    bool
	loadedAt    time.Time // when the player page was last sent to Apple Music
	problems    []problem // the last few things the player page complained about

	quitting sync.Once
}

// problem is one complaint from the player page, kept for Copy diagnostics.
type problem struct {
	at    time.Time
	where string
	code  string
}

func newDesk(f flags, logger *slog.Logger, store *settings.Store) *Desk {
	d := &Desk{flags: f, log: logger, store: store, barWidth: barStartWidth, loadedAt: time.Now()}
	d.eng = engine.New(func(js string) {
		if d.player != nil {
			d.player.ExecJS(js)
		}
	})
	return d
}

// build creates the windows and the tray icon. It runs before the app's event loop starts.
func (d *Desk) build(app *application.App) {
	d.app = app
	prefs := d.store.Get()
	paper := application.NewRGB(0xfa, 0xf6, 0xef)
	if d.dark(prefs) {
		paper = application.NewRGB(0x1a, 0x16, 0x14)
	}

	playerOptions := application.WebviewWindowOptions{
		Name:            winPlayer,
		Title:           "Apple Music",
		URL:             playerURL,
		Width:           playerWidth,
		Height:          playerHeight,
		InitialPosition: application.WindowXY,
		X:               parked,
		Y:               parked,
		Windows:         application.WindowsWindow{HiddenOnTaskbar: true, ExStyle: shell.ExToolWindow | shell.ExNoActivate},
		// The page needs none of these, so it gets none of them.
		Permissions: map[application.PermissionType]application.Permission{
			application.PermissionMicrophone:    application.PermissionDeny,
			application.PermissionCamera:        application.PermissionDeny,
			application.PermissionGeolocation:   application.PermissionDeny,
			application.PermissionNotifications: application.PermissionDeny,
			application.PermissionClipboardRead: application.PermissionDeny,
		},
	}
	if d.flags.showPlayer {
		playerOptions.X, playerOptions.Y = 80, 80
		playerOptions.Windows = application.WindowsWindow{}
	}
	d.player = app.Window.NewWithOptions(playerOptions)
	d.player.OnWindowEvent(events.Windows.WebViewNavigationCompleted, func(*application.WindowEvent) {
		d.eng.Reset()
		// Wails holds scripts back until its own runtime reports in, and a page from the web
		// never will. Report in on the page's behalf, then put the bridge in.
		d.player.HandleMessage("wails:runtime:ready")
		d.player.ExecJS(engine.BridgeScript)
	})
	// The page is the app's engine, so its window is never really closed.
	d.player.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		e.Cancel()
		go d.endSignIn()
	})

	d.panel = app.Window.NewWithOptions(d.offstage(application.WebviewWindowOptions{
		Name:             winPanel,
		Title:            appName,
		URL:              "/",
		Width:            panelWidth,
		Height:           panelHeight,
		Frameless:        true,
		DisableResize:    true,
		AlwaysOnTop:      true,
		Hidden:           true,
		HideOnEscape:     true,
		BackgroundColour: paper,
		Windows:          application.WindowsWindow{HiddenOnTaskbar: true},
	}))
	// The panel is a flyout: it goes away when the listener turns to something else.
	d.panel.OnWindowEvent(events.Windows.WindowInactive, func(*application.WindowEvent) { d.hidePanel() })
	d.panel.OnWindowEvent(events.Common.WindowHide, func(*application.WindowEvent) { d.panelHidden() })
	d.panel.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		e.Cancel()
		d.hidePanel()
	})

	d.bar = app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:            winBar,
		Title:           appName,
		URL:             "/bar.html",
		Width:           barStartWidth,
		Height:          48,
		Frameless:       true,
		DisableResize:   true,
		BackgroundType:  application.BackgroundTypeTransparent,
		InitialPosition: application.WindowXY,
		X:               parked,
		Y:               parked,
		Windows: application.WindowsWindow{
			HiddenOnTaskbar:                   true,
			DisableFramelessWindowDecorations: true,
			// A click on the bar must not take the keyboard away from what the listener is
			// working in, and showing it must not either.
			ExStyle: shell.ExToolWindow | shell.ExNoActivate | shell.ExTopmost | shell.ExNoRedirectionBitmap,
		},
	})
	d.bar.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) { e.Cancel() })

	d.prefs = app.Window.NewWithOptions(d.offstage(application.WebviewWindowOptions{
		Name:             winPrefs,
		Title:            appName,
		URL:              "/settings.html",
		Width:            prefsWidth,
		Height:           prefsHeight,
		MinWidth:         560,
		MinHeight:        420,
		Hidden:           true,
		BackgroundColour: paper,
	}))
	d.prefs.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		e.Cancel()
		d.prefs.Hide()
	})

	d.tray = newTray(d)

	d.eng.OnChange(d.stateChanged)
	d.eng.OnError(d.playerError)
	d.store.OnChange(d.settingsChanged)
	app.Event.OnApplicationEvent(events.Common.ThemeChanged, func(*application.ApplicationEvent) {
		d.emitPrefs()
	})
	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		d.syncStartup()
		go d.watch()
	})
}

// offstage changes a window's options for a self-test: the window is open from the start,
// so its page runs and can be photographed, but it is off screen and cannot take the keyboard
// from whoever is using the computer. Outside a self-test the options are left alone.
func (d *Desk) offstage(o application.WebviewWindowOptions) application.WebviewWindowOptions {
	if !d.flags.selftest {
		return o
	}
	o.Hidden = false
	o.AlwaysOnTop = false
	o.InitialPosition = application.WindowXY
	o.X, o.Y = 0, 6000
	o.Windows.HiddenOnTaskbar = true
	o.Windows.ExStyle = shell.ExToolWindow | shell.ExNoActivate
	return o
}

// stage puts a self-test's windows where they can be photographed at their true size: off
// screen, but only just below the main monitor, so that it is the nearest one and they are
// drawn at its scale. (Parked far away, they take the scale of whichever monitor is nearest
// that far corner.) With a monitor below the main one they will be in view on it.
func (d *Desk) stage() {
	if !d.flags.selftest {
		return
	}
	whole, _, ok := shell.Monitor(mainScreen)
	if !ok {
		return
	}
	dpi := shell.MonitorDPI(mainScreen)
	left := whole.Left + 100
	for _, w := range []struct {
		win           *application.WebviewWindow
		width, height int
	}{{d.panel, panelWidth, panelHeight}, {d.prefs, prefsWidth, prefsHeight}} {
		r := shell.Rect{Left: left, Top: whole.Bottom + 64}
		r.Right, r.Bottom = r.Left+shell.Scale(w.width, dpi), r.Top+shell.Scale(w.height, dpi)
		setRect(hwnd(w.win), r)
		left = r.Right + 40
	}
}

// rawMessage takes what the Apple Music page posts. Nothing else is listened to: not other
// windows, and not that window once it has left Apple Music.
func (d *Desk) rawMessage(w application.Window, message string, origin *application.OriginInfo) {
	if w == nil || origin == nil {
		return
	}
	if w.Name() != winPlayer {
		// The app's own pages post nothing, except their answers to a self-test.
		if d.flags.selftest && strings.HasPrefix(message, reportPrefix) {
			takeReport(message[len(reportPrefix):])
		}
		return
	}
	if !isAppleMusic(origin.Origin) || (origin.TopOrigin != "" && !isAppleMusic(origin.TopOrigin)) {
		return
	}
	d.eng.HandleMessage(message)
}

func isAppleMusic(address string) bool {
	u, err := url.Parse(address)
	return err == nil && u.Scheme == "https" && u.Hostname() == "music.apple.com"
}

// state is the player as the interface should see it. With --preview the interface is told
// the listener is signed in, so everything but the library can be tried without an account.
func (d *Desk) state() engine.State {
	s := d.eng.State()
	if d.flags.preview && s.Stage == engine.StageReady {
		s.Authorized = true
	}
	return s
}

func (d *Desk) stateChanged(engine.State) {
	s := d.state()
	d.log.Debug("player", "stage", s.Stage, "playback", s.Playback, "playing", s.Playing, "authorized", s.Authorized, "time", s.Time, "volume", s.Volume)
	d.app.Event.Emit("player", s)
	d.tray.show(s)

	d.mu.Lock()
	done := d.signingIn && s.Authorized && !d.flags.preview
	d.mu.Unlock()
	if done {
		go func() {
			d.endSignIn()
			d.showPanel()
		}()
	}
}

func (d *Desk) playerError(where, message string) {
	d.log.Warn("the player page reported a problem", "where", where, "code", errorCode(message))
	d.log.Debug("the player page reported a problem", "where", where, "message", message)
	d.mu.Lock()
	d.problems = append(d.problems, problem{at: time.Now(), where: where, code: errorCode(message)})
	if len(d.problems) > 20 {
		d.problems = d.problems[len(d.problems)-20:]
	}
	d.mu.Unlock()
}

func (d *Desk) settingsChanged(s settings.Settings) {
	d.emitPrefs()
	d.tray.relabel(s)
	d.placeBar()
}

func (d *Desk) emitPrefs() {
	d.app.Event.Emit("settings", d.prefsView())
}

// dark reports whether the panel and the Settings window should use the dark theme.
func (d *Desk) dark(s settings.Settings) bool {
	switch s.Theme {
	case "dark":
		return true
	case "system":
		return !shell.AppsAreLight()
	}
	return false
}

// ---------- the Apple Music page ----------

// mainScreen is a point on the main monitor, for asking Windows about that monitor.
var mainScreen = shell.Rect{Right: 1, Bottom: 1}

// setRect moves and sizes a window. Crossing to a monitor with a different scale makes
// Windows resize the window on the way, so the rectangle is checked and, if need be, set
// again once the window has arrived.
func setRect(h uintptr, r shell.Rect) {
	for try := 0; try < 5; try++ {
		application.InvokeSync(func() { shell.SetRect(h, r) })
		time.Sleep(30 * time.Millisecond)
		if now, ok := shell.WindowRect(h); !ok || now == r {
			return
		}
	}
}

func hwnd(w *application.WebviewWindow) uintptr {
	if w == nil {
		return 0
	}
	return uintptr(w.NativeWindow())
}

// beginSignIn brings the Apple Music page on screen and asks it for its sign-in sheet. The
// listener types their Apple Account details into Apple's page; the app never sees them.
func (d *Desk) beginSignIn() {
	h := hwnd(d.player)
	if h == 0 || d.flags.selftest {
		return
	}
	d.mu.Lock()
	d.signingIn = true
	d.mu.Unlock()
	d.hidePanel()

	dpi := shell.MonitorDPI(mainScreen)
	w, ht := shell.Scale(playerWidth, dpi), shell.Scale(playerHeight, dpi)
	_, work, ok := shell.Monitor(mainScreen)
	r := shell.Rect{Left: 80, Top: 80, Right: 80 + w, Bottom: 80 + ht}
	if ok {
		if w > work.Width() {
			w = work.Width()
		}
		if ht > work.Height() {
			ht = work.Height()
		}
		r.Left = work.Left + (work.Width()-w)/2
		r.Top = work.Top + (work.Height()-ht)/2
		r.Right, r.Bottom = r.Left+w, r.Top+ht
	}
	application.InvokeSync(func() { shell.SetExStyle(h, shell.ExAppWindow) })
	setRect(h, r)
	application.InvokeSync(func() { shell.Activate(h) })
	d.player.Focus()
	d.eng.Do("signIn", nil)
}

// endSignIn puts the Apple Music page back out of sight.
func (d *Desk) endSignIn() {
	d.mu.Lock()
	was := d.signingIn
	d.signingIn = false
	d.mu.Unlock()
	if !was || d.flags.showPlayer {
		return
	}
	d.parkPlayer()
	// If the listener wandered off to another page while the window was up, come back.
	if d.eng.State().Stage != engine.StageReady {
		d.reload()
	}
}

func (d *Desk) parkPlayer() {
	h := hwnd(d.player)
	if h == 0 {
		return
	}
	application.InvokeSync(func() {
		shell.SetExStyle(h, shell.ExToolWindow|shell.ExNoActivate)
		shell.Move(h, parked, parked)
	})
}

func (d *Desk) reload() {
	d.mu.Lock()
	d.loadedAt = time.Now()
	d.mu.Unlock()
	d.player.SetURL(playerURL)
}

// ---------- the panel ----------

// togglePanel opens the panel, or closes it if it is open.
func (d *Desk) togglePanel() {
	d.mu.Lock()
	open := d.panelOpen
	d.mu.Unlock()
	if open {
		d.hidePanel()
		return
	}
	d.showPanel()
}

// toggleFromTray is togglePanel for a click on the tray icon. That click has, a moment
// before, taken the foreground from the panel and so closed it. Opening it again would make
// the icon a button that cannot close what it opens.
func (d *Desk) toggleFromTray() {
	d.mu.Lock()
	justClosed := time.Since(d.panelClosed) < 300*time.Millisecond
	d.mu.Unlock()
	if justClosed {
		return
	}
	d.togglePanel()
}

func (d *Desk) showPanel() {
	h := hwnd(d.panel)
	if h == 0 || d.flags.selftest {
		return
	}
	r := d.panelRect()
	before := shell.Foreground()
	setRect(h, r)
	d.panel.Show()
	application.InvokeSync(func() { shell.Activate(h) })
	d.panel.Focus()

	d.mu.Lock()
	d.panelOpen = true
	d.panelOver = before
	d.mu.Unlock()
	// The page slept while it was hidden. Bring it up to date.
	d.app.Event.Emit("player", d.state())
}

func (d *Desk) hidePanel() {
	d.mu.Lock()
	open := d.panelOpen
	d.mu.Unlock()
	if open {
		d.panel.Hide()
	}
}

// panelHidden runs whenever the panel goes away, whoever hid it.
func (d *Desk) panelHidden() {
	d.mu.Lock()
	if d.panelOpen {
		d.panelOpen = false
		d.panelClosed = time.Now()
	}
	d.mu.Unlock()
}

// panelRect works out where the panel opens: against the bar when there is one, otherwise
// against the tray icons.
func (d *Desk) panelRect() shell.Rect {
	d.mu.Lock()
	anchor := d.barRect
	d.mu.Unlock()
	if anchor.Empty() {
		if bar, _, ok := shell.Taskbar(); ok {
			anchor, _ = shell.TrayArea(bar)
		}
	}
	// Sizes follow the monitor the panel is about to open on, not the one it was last on.
	dpi := shell.MonitorDPI(anchor)
	w, ht, gap := shell.Scale(panelWidth, dpi), shell.Scale(panelHeight, dpi), shell.Scale(edge, dpi)
	whole, work, ok := shell.Monitor(anchor)
	if !ok {
		return shell.Rect{Left: 100, Top: 100, Right: 100 + w, Bottom: 100 + ht}
	}
	if anchor.Empty() {
		// No taskbar to go by. The bottom right corner is where it usually is.
		anchor = shell.Rect{Left: whole.Right - 1, Top: whole.Bottom - 1, Right: whole.Right, Bottom: whole.Bottom}
	}
	if limit := work.Height() - 2*gap; ht > limit {
		ht = limit
	}
	x, y := shell.PanelPos(anchor, work, w, ht, gap)
	return shell.Rect{Left: x, Top: y, Right: x + w, Bottom: y + ht}
}

// ---------- the Settings window ----------

func (d *Desk) showPrefs() {
	d.hidePanel()
	h := hwnd(d.prefs)
	if h == 0 || d.flags.selftest {
		return
	}
	if !d.prefs.IsVisible() {
		// Fit the window to the screen it opens on; the design is taller than many laptops.
		dpi := shell.MonitorDPI(mainScreen)
		w, ht := shell.Scale(prefsWidth, dpi), shell.Scale(prefsHeight, dpi)
		if _, work, ok := shell.Monitor(mainScreen); ok {
			gap := shell.Scale(edge, dpi)
			if limit := work.Height() - 2*gap; ht > limit {
				ht = limit
			}
			if limit := work.Width() - 2*gap; w > limit {
				w = limit
			}
			x := work.Left + (work.Width()-w)/2
			y := work.Top + (work.Height()-ht)/2
			setRect(h, shell.Rect{Left: x, Top: y, Right: x + w, Bottom: y + ht})
		}
	}
	d.prefs.Show()
	application.InvokeSync(func() { shell.Activate(h) })
	d.prefs.Focus()
}

// ---------- the bar ----------

// setBarWidth records how wide the bar page needs its window to be.
func (d *Desk) setBarWidth(width int) {
	if width < 40 {
		width = 40
	}
	if width > 800 {
		width = 800
	}
	d.mu.Lock()
	changed := d.barWidth != width
	d.barWidth = width
	d.mu.Unlock()
	if changed {
		d.placeBar()
	}
}

// placeBar puts the bar where it belongs on the taskbar, or parks it when it should not be
// seen: the listener chose the tray, the taskbar is out of sight, or something is full screen.
func (d *Desk) placeBar() {
	h := hwnd(d.bar)
	if h == 0 {
		return
	}
	d.mu.Lock()
	if d.dragging {
		d.mu.Unlock()
		return
	}
	width := d.barWidth
	was := d.barRect
	d.mu.Unlock()

	prefs := d.store.Get()
	want, ok := d.barTarget(h, prefs, width)
	if !ok {
		if !was.Empty() {
			application.InvokeSync(func() { shell.Move(h, parked, parked) })
			d.mu.Lock()
			d.barRect = shell.Rect{}
			d.mu.Unlock()
			d.log.Debug("bar parked")
		}
		return
	}
	now, _ := shell.WindowRect(h)
	if now != want {
		d.log.Debug("bar placed", "left", want.Left, "top", want.Top, "width", want.Width(), "height", want.Height())
		application.InvokeSync(func() { shell.Place(h, want) })
	} else {
		// The taskbar climbs back over the bar whenever it is clicked. Climb back over it.
		application.InvokeSync(func() { shell.Raise(h) })
	}
	d.mu.Lock()
	d.barRect = want
	d.mu.Unlock()
}

// barTarget is the rectangle the bar should have, and whether it should be on screen at all.
func (d *Desk) barTarget(h uintptr, prefs settings.Settings, width int) (shell.Rect, bool) {
	if prefs.Home != "bar" || shell.Busy() {
		return shell.Rect{}, false
	}
	taskbar, rect, ok := shell.Taskbar()
	if !ok || !rect.Horizontal() {
		return shell.Rect{}, false
	}
	// A taskbar set to hide itself sits just off the edge of the screen until it is wanted.
	if whole, _, ok := shell.Monitor(rect); ok {
		if rect.Bottom > whole.Bottom+rect.Height()/2 || rect.Top < whole.Top-rect.Height()/2 {
			return shell.Rect{}, false
		}
	}
	tray, _ := shell.TrayArea(taskbar)
	dpi := shell.DPI(taskbar)
	want, _ := shell.BarRect(rect, tray, shell.Scale(width, dpi), shell.Scale(prefs.BarOffset, dpi), shell.Scale(edge, dpi))
	return want, !want.Empty()
}

// dragBar follows the pointer along the taskbar until the mouse button comes up, then
// remembers where the bar was left.
func (d *Desk) dragBar() {
	h := hwnd(d.bar)
	taskbar, rect, ok := shell.Taskbar()
	startX, okX := shell.CursorX()
	d.mu.Lock()
	start := d.barRect
	if h == 0 || !ok || !okX || start.Empty() || d.dragging {
		d.mu.Unlock()
		return
	}
	d.dragging = true
	d.mu.Unlock()

	tray, _ := shell.TrayArea(taskbar)
	dpi := shell.DPI(taskbar)
	gap := shell.Scale(edge, dpi)
	_, right := shell.BarRange(rect, tray, gap)
	startOffset := right - start.Right
	offset := startOffset

	deadline := time.Now().Add(time.Minute)
	for shell.LeftButtonDown() && time.Now().Before(deadline) {
		if x, ok := shell.CursorX(); ok {
			var want shell.Rect
			want, offset = shell.BarRect(rect, tray, start.Width(), startOffset-(x-startX), gap)
			application.InvokeSync(func() { shell.Place(h, want) })
			d.mu.Lock()
			d.barRect = want
			d.mu.Unlock()
		}
		time.Sleep(16 * time.Millisecond)
	}

	d.mu.Lock()
	d.dragging = false
	d.mu.Unlock()
	if _, err := d.store.Update(func(s *settings.Settings) { s.BarOffset = shell.Unscale(offset, dpi) }); err != nil {
		d.log.Warn("the bar's place could not be saved", "err", err)
	}
}

// ---------- keeping watch ----------

// watch looks after the things Windows gives no notice of: the taskbar moving or covering
// the bar, a full-screen app starting, the player window being brought back on screen by a
// change of monitors, and a page that never loaded.
func (d *Desk) watch() {
	tick := time.NewTicker(400 * time.Millisecond)
	defer tick.Stop()
	for range tick.C {
		d.placeBar()
		d.watchPanel()
		d.watchPlayer()
	}
}

// watchPanel closes the panel when the listener has moved on to another window. Windows
// tells the panel so itself when it had the foreground; this covers the times it was never
// given it.
func (d *Desk) watchPanel() {
	d.mu.Lock()
	open, over := d.panelOpen, d.panelOver
	d.mu.Unlock()
	if !open {
		return
	}
	switch fg := shell.Foreground(); {
	case fg == hwnd(d.panel):
		d.mu.Lock()
		d.panelOver = fg
		d.mu.Unlock()
	case fg != over && fg != 0:
		d.hidePanel()
	}
}

func (d *Desk) watchPlayer() {
	d.mu.Lock()
	signingIn, loadedAt := d.signingIn, d.loadedAt
	d.mu.Unlock()
	if signingIn || d.flags.showPlayer {
		return
	}
	if r, ok := shell.WindowRect(hwnd(d.player)); ok && shell.OnScreen(r) {
		d.log.Info("the player window was on screen; parking it again")
		d.parkPlayer()
	}
	// No word from the page for a while means it did not load: no network, most likely.
	if d.eng.State().Stage != engine.StageReady && time.Since(loadedAt) > 45*time.Second {
		d.log.Info("the player page is not answering; loading it again")
		d.reload()
	}
}

// syncStartup makes the Start with Windows setting match what Windows will actually do.
func (d *Desk) syncStartup() {
	if d.flags.selftest {
		return
	}
	on, err := d.app.Autostart.IsEnabled()
	if err != nil {
		d.log.Warn("could not read the startup entry", "err", err)
		return
	}
	if on != d.store.Get().Startup {
		d.store.Update(func(s *settings.Settings) { s.Startup = on })
	}
}

// quit stops the music and closes the app.
func (d *Desk) quit() {
	d.quitting.Do(func() {
		go func() {
			d.eng.Do("pause", nil)
			// Long enough for the page to pause and say so before its window goes.
			time.Sleep(200 * time.Millisecond)
			d.app.Quit()
		}()
	})
}

// callerIsPlayer reports whether a call from a page came from the Apple Music page. That
// page is not part of the app and gets to call nothing.
func callerIsPlayer(ctx context.Context) bool {
	w, ok := ctx.Value(application.WindowKey).(application.Window)
	return ok && w != nil && w.Name() == winPlayer
}
