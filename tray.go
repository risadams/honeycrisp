package main

import (
	"strings"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/risadams/honeycrisp/branding"
	"github.com/risadams/honeycrisp/internal/engine"
	"github.com/risadams/honeycrisp/internal/settings"
)

// trayText is the tray menu in each language the app speaks. The windows have their own
// copy of these and many more in frontend/src/i18n.ts.
var trayText = map[string]map[string]string{
	"en": {
		"play": "Play", "pause": "Pause", "next": "Next song", "previous": "Previous song",
		"panel": "Open the panel", "onBar": "Show on the taskbar", "settings": "Settings",
		"quit": "Quit Honeycrisp", "nothing": "Nothing playing", "signedOut": "Not signed in",
		"starting": "Starting…",
	},
	"fr": {
		"play": "Lecture", "pause": "Pause", "next": "Morceau suivant", "previous": "Morceau précédent",
		"panel": "Ouvrir le panneau", "onBar": "Afficher dans la barre des tâches", "settings": "Réglages",
		"quit": "Quitter Honeycrisp", "nothing": "Aucune lecture en cours", "signedOut": "Non connecté",
		"starting": "Démarrage…",
	},
	"es": {
		"play": "Reproducir", "pause": "Pausa", "next": "Canción siguiente", "previous": "Canción anterior",
		"panel": "Abrir el panel", "onBar": "Mostrar en la barra de tareas", "settings": "Ajustes",
		"quit": "Salir de Honeycrisp", "nothing": "No hay nada en reproducción", "signedOut": "Sesión no iniciada",
		"starting": "Iniciando…",
	},
}

// trayIcon is the icon by the clock and its menu. It is always there, whether or not the bar
// is on the taskbar: it is how the listener gets to Settings and Quit.
type trayIcon struct {
	desk *Desk
	tray *application.SystemTray

	header, toggle, next, previous, panel, onBar, settings, quit *application.MenuItem

	mu     sync.Mutex
	lang   string
	last   engine.State
	icon   string // which icon is showing
	title  string // the menu's first line, as last set
	action string // "play" or "pause", as last set
	usable bool   // whether the playback items were last enabled
}

func newTray(d *Desk) *trayIcon {
	prefs := d.store.Get()
	text := trayText[prefs.Language]
	t := &trayIcon{desk: d, lang: prefs.Language, icon: branding.TraySignedOut, title: text["starting"], action: "play"}

	menu := d.app.NewMenu()
	t.header = menu.Add(text["starting"]).SetEnabled(false)
	menu.AddSeparator()
	t.toggle = menu.Add(text["play"]).SetEnabled(false).OnClick(func(*application.Context) { d.eng.Do("toggle", nil) })
	t.next = menu.Add(text["next"]).SetEnabled(false).OnClick(func(*application.Context) { d.eng.Do("next", nil) })
	t.previous = menu.Add(text["previous"]).SetEnabled(false).OnClick(func(*application.Context) { d.eng.Do("prev", nil) })
	menu.AddSeparator()
	t.panel = menu.Add(text["panel"]).OnClick(func(*application.Context) { d.showPanel() })
	t.onBar = menu.AddCheckbox(text["onBar"], prefs.Home == "bar").OnClick(func(*application.Context) {
		if _, err := d.store.Update(func(s *settings.Settings) {
			if s.Home == "bar" {
				s.Home = "tray"
			} else {
				s.Home = "bar"
			}
		}); err != nil {
			d.log.Warn("the setting could not be saved", "err", err)
		}
	})
	t.settings = menu.Add(text["settings"]).OnClick(func(*application.Context) { d.showPrefs() })
	menu.AddSeparator()
	t.quit = menu.Add(text["quit"]).OnClick(func(*application.Context) { d.quit() })

	t.tray = d.app.SystemTray.New()
	t.tray.SetIcon(branding.TrayIcon(t.icon, false))
	t.tray.SetDarkModeIcon(branding.TrayIcon(t.icon, true))
	t.tray.SetTooltip(appName)
	t.tray.SetMenu(menu)
	t.tray.OnClick(d.toggleFromTray)
	t.tray.OnRightClick(func() { t.tray.OpenMenu() })
	return t
}

// show brings the icon, the tooltip and the menu in line with the player. It is called on
// every report from the player, so it touches only what has changed.
func (t *trayIcon) show(s engine.State) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.last = s
	text := trayText[t.lang]

	icon, title := branding.TraySignedOut, text["signedOut"]
	switch {
	case s.Stage != engine.StageReady:
		title = text["starting"]
	case !s.Authorized:
	case s.Item == nil:
		icon, title = branding.TrayPaused, text["nothing"]
	default:
		icon, title = branding.TrayPaused, s.Item.Title
		if s.Item.Artist != "" {
			title += " · " + s.Item.Artist
		}
		if s.Playing {
			icon = branding.TrayPlaying
		}
	}
	action := "play"
	if s.Playing {
		action = "pause"
	}
	usable := s.Stage == engine.StageReady && s.Authorized && s.Item != nil

	if icon != t.icon {
		t.icon = icon
		t.tray.SetIcon(branding.TrayIcon(icon, false))
		t.tray.SetDarkModeIcon(branding.TrayIcon(icon, true))
	}
	if title != t.title {
		t.title = title
		t.header.SetLabel(menuLabel(title, 60))
		tip := appName
		if usable {
			tip = clipRunes(title, 100)
		}
		t.tray.SetTooltip(tip)
	}
	if action != t.action {
		t.action = action
		t.toggle.SetLabel(text[action])
	}
	if usable != t.usable {
		t.usable = usable
		t.toggle.SetEnabled(usable)
		t.next.SetEnabled(usable)
		t.previous.SetEnabled(usable)
	}
}

// relabel puts the menu into the chosen language and ticks Show on the taskbar to match.
func (t *trayIcon) relabel(prefs settings.Settings) {
	t.mu.Lock()
	changed := t.lang != prefs.Language
	t.lang = prefs.Language
	last := t.last
	if changed {
		// Force show to write the first line and the play item again.
		t.title, t.action = "", ""
	}
	t.mu.Unlock()

	t.onBar.SetChecked(prefs.Home == "bar")
	if !changed {
		return
	}
	text := trayText[prefs.Language]
	t.next.SetLabel(text["next"])
	t.previous.SetLabel(text["previous"])
	t.panel.SetLabel(text["panel"])
	t.onBar.SetLabel(text["onBar"])
	t.settings.SetLabel(text["settings"])
	t.quit.SetLabel(text["quit"])
	t.show(last)
}

// menuLabel makes a song title safe to use as a menu item: not too long, and with any
// ampersand doubled so Windows does not take it for a keyboard shortcut.
func menuLabel(s string, max int) string {
	return strings.ReplaceAll(clipRunes(s, max), "&", "&&")
}

func clipRunes(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max-1]) + "…"
}
