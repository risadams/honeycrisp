<p align="center">
  <img src="branding/png/appicon-128.png" width="96" height="96" alt="The Honeycrisp icon: a rose apple with sound bars">
</p>

# Honeycrisp

Honeycrisp puts Apple Music on the Windows taskbar: the cover and the song sit next to the
clock, and a small panel with your playlists, Apple Music's suggestions, lyrics and search
opens when you click them.

![The Honeycrisp panel: the playlist grid in the light theme and Discover in the dark one, with sample songs](docs/panel.png)

![The bar on a taskbar, left of the tray icons and the clock, showing a cover, a song and its artist, with sample songs](docs/img/taskbar-light.webp#gh-light-mode-only)
![The bar on a taskbar, left of the tray icons and the clock, showing a cover, a song and its artist, with sample songs](docs/img/taskbar-dark.webp#gh-dark-mode-only)

The [docs](https://risadams.github.io/honeycrisp/) cover every part of it, with step-by-step
walkthroughs for the common jobs. The same pages are in [`docs/`](docs/README.md).

## Why

To see what's playing on Apple Music, or to skip a song, you need a whole window: Apple's
app, or a browser tab. Honeycrisp keeps the song on the taskbar, where you can already see
it, and gives the rest of the screen back. If that's still too much, it shrinks to an icon
in the tray.

It plays through Apple's own web player, which it keeps out of sight. You sign in on Apple's
page, so Honeycrisp never sees your password.

Version 0.1.0 is a first pass. [Where it stands](#where-it-stands) lists what's been tested
and what hasn't.

## Quick start

Download
[honeycrisp-amd64-installer.exe](https://github.com/risadams/honeycrisp/releases/latest/download/honeycrisp-amd64-installer.exe)
from the [newest release](https://github.com/risadams/honeycrisp/releases/latest) and run it.
It needs Windows 11 on a 64-bit Intel or AMD PC, and it installs for your account only, with
no administrator prompt.

The installer isn't signed, so Windows stops it with "Windows protected your PC". Choose
**More info**, then **Run anyway**. The release's page gives the SHA-256 of each file, if
you'd like to check your download first.

An apple appears by the clock, and the taskbar says "Sign in to Apple Music". Click it, then
choose **Sign in**. To stop Honeycrisp, right-click the apple and choose **Quit Honeycrisp**.

### Building it from source

You need:

- Windows 11, the only version it's been run on. The WebView2 runtime it uses comes with
  Windows 11.
- [Go](https://go.dev/dl/) 1.26 or later
- [Node.js](https://nodejs.org/) 22.12 or later. In the 20 line, 20.19 or later also works.
- The Wails 3 command line, version 3.1.0:

```powershell
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

Then clone, build and run:

```powershell
git clone https://github.com/risadams/honeycrisp.git
cd honeycrisp
.\run.ps1
```

The script installs the frontend's packages, builds the release version as
`bin\honeycrisp.exe`, starts it and ends.

If PowerShell refuses to run scripts on your machine, start it this way:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

If you don't have an Apple Music subscription, `.\run-dev.ps1 -Preview` runs a test build that
skips sign-in. Search and the charts in Discover work, and songs play as 30-second previews.

## Usage

### The bar on the taskbar

| Do this | To |
| :--- | :--- |
| Click it | Open or close the panel |
| Hover over it | Show the previous, play, next and favorite buttons |
| Scroll over it | Turn the volume up or down |
| Drag it sideways | Move it along the taskbar |

The bar takes the taskbar's colours, light or dark. It steps aside while a full-screen app
or a presentation has the screen.

### The tray icon

The icon shows whether a song is playing or paused, or that you're signed out. Click it for
the panel. Right-click it for play and pause, next and previous song, **Show on the taskbar**,
**Settings** and **Quit Honeycrisp**.

### The panel

- **Playlists** shows your library as a grid of covers, with your favorite songs first. Type
  in the box to find a playlist, or switch the sort between A to Z and recently added. Two
  playlists can share a name, so the line under each says the year you added it (or "Apple"
  for one saved from Apple Music) and how many songs it holds. Click a cover to open it,
  then press **Play** or **Shuffle**, or click a song.
- **Discover** has your personal station, Apple Music's picks for you, what you play most,
  what you played last, and the top albums and playlists. Click an album or a playlist to
  open it. A station starts playing.
- **Lyrics** follows the song when Apple Music has timed lyrics for it. Click a line to jump
  there.
- **Search** looks through the Apple Music catalogue for songs, artists and albums.

Above the tabs are the song, a seek bar and the play buttons. The heart to their left adds
the song to your favorites in Apple Music, or takes it out again. Every song in a list has a
heart too. The switch to their right turns shuffle on and off, and stays the way you leave
it. The line under the seek bar names the playlist, album or station the songs are coming
from. The volume is at the bottom. The panel closes when you press Esc or click somewhere
else.

### Command-line switches

Starting Honeycrisp a second time opens the panel of the copy that is already running.

| Switch | What it does |
| :--- | :--- |
| `--preview` | Use the interface without signing in; songs play as 30-second previews |
| `--quit` | Ask the Honeycrisp that is already running to quit, then exit |
| `--show-player` | Keep the Apple Music page on screen instead of out of sight |
| `--verbose` | Log more, including what the Apple Music page reports |
| `--selftest` | Start up, drive the interface through a muted preview, report and exit |
| `--selftest-pause 5s` | How long the self-test holds still at each point worth a screenshot |

## Configuration

Everything is set in the Settings window, which you open from the panel or the tray menu.
Changes apply at once.

![The Settings window](docs/settings.png)

Your choices are kept in `%APPDATA%\Honeycrisp\settings.json`. None of the keys is required.
A missing or unknown value falls back to its default.

| Setting | Key | Values | Default |
| :--- | :--- | :--- | :--- |
| Lives in | `home` | `bar` (the taskbar), `tray` | `bar` |
| Theme | `theme` | `light` (Ink Paper), `dark` (Ink Parchment), `system` (Match Windows) | `light` |
| Ink | `accent` | `rose`, `teal`, `plum`, `sepia` | `rose` |
| Bar size | `barSize` | `s`, `m`, `l` | `m` |
| Bar view | `barView` | `full` (cover and text), `cover` | `full` |
| Hover buttons | `buttons.previous`, `buttons.play`, `buttons.next`, `buttons.favorite` | `true`, `false` | `true` |
| Hover buttons: copy link | `buttons.copyLink` | `true`, `false` | `false` |
| Language | `language` | `en`, `fr`, `es` | `en` |
| Start with Windows | `startup` | `true`, `false` | `false` |
| (set by dragging the bar) | `barOffset` | How far left of the tray icons the bar sits, in pixels at 100% scaling | `0` |

Honeycrisp writes to two folders:

| What | Where |
| :--- | :--- |
| Settings | `%APPDATA%\Honeycrisp\settings.json` |
| Log | `%LOCALAPPDATA%\Honeycrisp\honeycrisp.log` |
| Your Apple Music sign-in, held by WebView2 | `%LOCALAPPDATA%\Honeycrisp\WebView2` |

**Copy diagnostics** in Settings puts a short report on the clipboard for a bug report. It
holds times and error codes, and nothing about your songs or your account.

## How it works

Honeycrisp is a Go program built on [Wails 3](https://v3.wails.io/). It opens four WebView2
windows. Three are its own pages: the bar, the panel and Settings. The fourth holds
`music.apple.com` and stays off screen except while you sign in.

Go puts a script into the Apple Music page. The script reports what the player is doing and
carries out commands such as play, seek and search. Go accepts its reports only from that
one window, and only while the page is `https://music.apple.com`. The bar, the panel and
Settings talk only to Go.

| Path | What is in it |
| :--- | :--- |
| `main.go`, `desk.go`, `tray.go`, `services.go` | Startup, the windows and where they go, the tray icon, and what the pages may call |
| `internal/engine` | The script for the Apple Music page, and the Go side that keeps its state |
| `internal/settings` | The settings file |
| `internal/shell` | Finding the taskbar and placing windows against it |
| `frontend` | The bar, the panel and Settings, in TypeScript, built with Vite |
| `branding` | The icons, and `icons.mjs`, which draws them |
| `build` | Wails build tasks and the Windows manifest |

## Development

`run-dev.ps1` is the way in. Its build keeps a console open, so the log shows in the window
you started it from. It asks a running Honeycrisp to quit first, because only one copy runs
at a time.

| Command | What it does |
| :--- | :--- |
| `.\run-dev.ps1` | Build and run |
| `.\run-dev.ps1 -Preview` | Run without signing in |
| `.\run-dev.ps1 -Log` | Run with the detailed log |
| `.\run-dev.ps1 -ShowPlayer` | Run with the Apple Music page on screen |
| `.\run-dev.ps1 -Live` | Run under `wails3 dev`, which rebuilds and reloads as you edit |
| `.\run-dev.ps1 -SkipBuild` | Run the last build as it is |
| `.\run-dev.ps1 -Test` | Run the Go unit tests (`go test ./...`) |
| `.\run-dev.ps1 -SelfTest` | Run the end-to-end check |

The end-to-end check starts the whole app off screen and muted, searches from the panel,
plays a preview, pauses it from the bar and changes two settings. It needs the network and
no account, and it leaves your own settings and sign-in alone. It ends like this, with an
exit code of 0:

```text
SELFTEST tray-mode "the bar left the taskbar"
SELFTEST PASS
```

`.\run.ps1` makes the release build, which has no console window, and starts it. To make
that build without starting it:

```powershell
wails3 build
```

Both scripts build to `bin\honeycrisp.exe`, so each replaces the other's build.

To redraw the icons after you change `branding/icons.mjs` (needs
[ImageMagick](https://imagemagick.org/)):

```powershell
wails3 task icons
```

### Making the installer

`.\package.ps1` runs the Go tests, makes the release build and packs it into an installer. It
needs [NSIS](https://nsis.sourceforge.io/Download) 3 as well as the tools above
(`winget install NSIS.NSIS`). Both files land in `bin\release`, a folder of their own, so a
Honeycrisp that's running from `bin\` keeps running:

| File | What it is |
| :--- | :--- |
| `honeycrisp.exe` | The app on its own |
| `honeycrisp-amd64-installer.exe` | The installer, with the app inside |

The installer installs for one account, with no administrator prompt:

- The app goes into `%LOCALAPPDATA%\Programs\Honeycrisp`, with a shortcut in the Start menu.
- Its last page offers to start Honeycrisp.
- Running a newer installer is the upgrade. It asks a Honeycrisp that's running to quit, then
  replaces it. Settings and the sign-in stay.
- `/S` installs without the wizard, and `/D=C:\some\folder` picks the folder. `/D` goes last,
  without quotes.

Uninstalling takes away the app, the shortcut and the Start with Windows entry. It asks before
it removes your settings and your Apple Music sign-in, and a silent uninstall
(`uninstall.exe /S`) keeps them.

To sign what it builds, set `HONEYCRISP_SIGN_SHA1` to the SHA-1 thumbprint of a code signing
certificate that `signtool` can reach. The app, the uninstaller and the installer are then
signed as they're packed, and the build stops if signing fails. Without the variable nothing
is signed, and Windows warns whoever downloads the installer.

The version number is `version` in `build\config.yml`. To change it:

1. Change it in `build\config.yml`.
2. Run `wails3 task common:update:build-assets`, which copies it into the three files Wails
   writes. The task also adds `build\darwin`, `build\ios` and `build\linux`. Delete those.
3. Change `version` in `main.go` to match.

`package.ps1` stops before it builds anything if those files disagree.

## Where it stands

As of 0.1.0, the end-to-end test covers startup, search, preview playback, the bar's place on
the taskbar, pausing from the bar, the chart shelves in Discover, opening an album from one,
playing it shuffled and in order, picking a song with shuffle on, the theme setting and
tray-only mode.

Sign-in and full-length playback have been checked by hand with a real account. Nothing else
that needs an account has been: the playlist grid, the favorites list, adding and removing a
favorite, your station and Apple Music's picks, and lyrics. Neither have dragging the bar,
scrolling over it for volume, and the panel closing when you click elsewhere.

The installer has been run in Windows Sandbox and nowhere else: through its pages and
silently, installing, upgrading over a running copy and uninstalling. It isn't signed. There's
no automatic update.

## License

Honeycrisp is released under the [Apache License 2.0](LICENSE).

Apple Music is a trademark of Apple Inc. Honeycrisp is not affiliated with Apple or endorsed
by it.
