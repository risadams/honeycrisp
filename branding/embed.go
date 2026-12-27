// Package branding carries the icons the running app needs. They are drawn by icons.mjs in
// this folder; see the comment at the top of that file.
package branding

import (
	"embed"
	"fmt"
)

//go:embed tray/*.ico
var trayIcons embed.FS

// Tray icon states.
const (
	TrayPlaying   = "playing"
	TrayPaused    = "paused"
	TraySignedOut = "signedout"
)

// TrayIcon returns the tray icon for a state, drawn for a light or a dark taskbar. Each file
// holds 16, 20, 24 and 32 pixel frames.
func TrayIcon(state string, dark bool) []byte {
	theme := "light"
	if dark {
		theme = "dark"
	}
	data, err := trayIcons.ReadFile(fmt.Sprintf("tray/%s-%s.ico", state, theme))
	if err != nil {
		// The names are constants and the files are embedded at build time, so this
		// cannot happen in a build that compiled.
		panic(err)
	}
	return data
}
