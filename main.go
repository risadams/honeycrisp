// Honeycrisp puts Apple Music on the Windows taskbar: a small bar with the cover and the
// song, a tray icon, and a panel with playlists, lyrics and search.
//
// The music itself is played by the Apple Music web player, which runs in a window of its own
// that the app keeps out of sight. See internal/engine for how the two talk.
package main

import (
	"embed"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/risadams/honeycrisp/internal/settings"
	"github.com/risadams/honeycrisp/internal/shell"
)

//go:embed all:frontend/dist
var assets embed.FS

// version is the app's version. A release build can set it with -ldflags "-X main.version=1.2.3".
var version = "0.1.0"

const (
	appName = "Honeycrisp"
	appID   = "io.github.risadams.honeycrisp"
)

// flags are the command line switches. They are for development and testing; the app needs
// none of them in normal use.
type flags struct {
	selftest   bool
	showPlayer bool
	preview    bool
	verbose    bool
	quit       bool
	pause      time.Duration
}

func main() {
	var f flags
	flag.BoolVar(&f.selftest, "selftest", false, "start up, drive the interface through a muted preview, report and exit")
	flag.BoolVar(&f.showPlayer, "show-player", false, "keep the Apple Music page on screen instead of out of sight")
	flag.BoolVar(&f.preview, "preview", false, "use the interface without signing in; songs play as 30-second previews")
	flag.BoolVar(&f.verbose, "verbose", false, "log more, including what the Apple Music page reports")
	flag.BoolVar(&f.quit, "quit", false, "ask the Honeycrisp that is already running to quit, then exit")
	flag.DurationVar(&f.pause, "selftest-pause", 0, "how long the self-test holds still at each point worth a screenshot")
	flag.Parse()
	if !f.selftest {
		// If a Honeycrisp is already running, it is about to be asked to open its panel. Only
		// the program the listener just started (this one) can give it leave to come forward.
		shell.AllowForeground()
	}
	if f.selftest {
		// A self-test has no account to sign in with.
		f.preview = true
	}

	dirs := appDirs(f)
	logger, closeLog := newLogger(dirs.cache, f)
	defer closeLog()
	if f.selftest {
		// Start every self-test from the defaults.
		os.Remove(filepath.Join(dirs.config, "settings.json"))
	}
	store, err := settings.Open(filepath.Join(dirs.config, "settings.json"))
	if err != nil {
		logger.Warn("settings could not be read; using the defaults", "err", err)
	}

	desk := newDesk(f, logger, store)

	options := application.Options{
		Name:        appName,
		Description: "Apple Music on your taskbar",
		Logger:      slog.New(quiet{logger.Handler()}),
		Assets:      application.AssetOptions{Handler: application.AssetFileServerFS(assets)},
		Services: []application.Service{
			application.NewService(&Player{desk: desk}),
			application.NewService(&Shell{desk: desk}),
			application.NewService(&Prefs{desk: desk}),
		},
		Windows: application.WindowsOptions{
			// A tray app has no last window to close. Quit comes from the tray menu.
			DisableQuitOnLastWindowClosed: true,
			WebviewUserDataPath:           filepath.Join(dirs.cache, "WebView2"),
			// The app starts playback from its own buttons, which the Apple Music page cannot
			// see as a click on itself.
			AdditionalBrowserArgs: []string{"--autoplay-policy=no-user-gesture-required"},
		},
		RawMessageHandler: desk.rawMessage,
	}
	if !f.selftest {
		// Starting the app a second time opens the panel of the one already running, or
		// with --quit tells it to stop.
		options.SingleInstance = &application.SingleInstanceOptions{
			UniqueID: appID,
			OnSecondInstanceLaunch: func(second application.SecondInstanceData) {
				if slices.Contains(second.Args, "--quit") || slices.Contains(second.Args, "-quit") {
					desk.quit()
					return
				}
				desk.showPanel()
			},
		}
	}

	app := application.New(options)
	if f.quit {
		// This is the only Honeycrisp running, so there was nobody to tell.
		logger.Info("nothing to quit")
		return
	}
	// A second copy never gets this far: it hands over to the first one inside New.
	logger.Info("starting", "version", version, "selftest", f.selftest, "preview", f.preview)
	desk.build(app)

	if f.selftest {
		go func() {
			code := runSelftest(desk)
			app.Quit()
			closeLog()
			os.Exit(code)
		}()
	}

	if err := app.Run(); err != nil {
		logger.Error("the app stopped with an error", "err", err)
		closeLog()
		os.Exit(1)
	}
}

// dirs are where the app keeps its files.
type dirs struct {
	config string // settings
	cache  string // the browser profile and the log
}

// appDirs works out the app's folders. A self-test gets folders of its own, so it can change
// the volume and the settings without touching the real ones.
func appDirs(f flags) dirs {
	config, err := os.UserConfigDir()
	if err != nil {
		config = os.TempDir()
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		cache = os.TempDir()
	}
	d := dirs{config: filepath.Join(config, appName), cache: filepath.Join(cache, appName)}
	if f.selftest {
		d.config = filepath.Join(d.cache, "selftest")
		d.cache = filepath.Join(d.cache, "selftest")
	}
	return d
}

// newLogger logs to honeycrisp.log in the cache folder and, when there is a console, to that
// too. The file starts afresh once it passes a megabyte.
func newLogger(dir string, f flags) (*slog.Logger, func()) {
	level := slog.LevelInfo
	if f.verbose {
		level = slog.LevelDebug
	}
	out := io.Writer(os.Stderr)
	closeLog := func() {}

	if err := os.MkdirAll(dir, 0o755); err == nil {
		path := filepath.Join(dir, "honeycrisp.log")
		mode := os.O_CREATE | os.O_WRONLY | os.O_APPEND
		if info, err := os.Stat(path); err == nil && info.Size() > 1<<20 {
			mode = os.O_CREATE | os.O_WRONLY | os.O_TRUNC
		}
		if file, err := os.OpenFile(path, mode, 0o644); err == nil {
			out = both{file, os.Stderr}
			var once sync.Once
			closeLog = func() { once.Do(func() { file.Close() }) }
		} else {
			fmt.Fprintln(os.Stderr, "honeycrisp: no log file:", err)
		}
	}
	return slog.New(slog.NewTextHandler(out, &slog.HandlerOptions{Level: level})), closeLog
}

// both writes to every writer and carries on past one that fails, as the console does in a
// build that has none.
type both []io.Writer

func (b both) Write(p []byte) (int, error) {
	for _, w := range b {
		w.Write(p)
	}
	return len(p), nil
}
