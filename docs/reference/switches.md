# Command-line switches

Honeycrisp needs no switches in normal use. These are for trying it without an account, for testing, and for stopping it from a script.

## The switches

| Switch | What it does |
| :--- | :--- |
| `--preview` | Use the interface without signing in. Songs play as 30-second previews |
| `--quit` | Ask the Honeycrisp that is already running to quit, then exit |
| `--show-player` | Keep the Apple Music page on screen instead of out of sight |
| `--verbose` | Log more, including what the Apple Music page reports |
| `--selftest` | Start up, drive the interface through a muted preview, report and exit |
| `--selftest-pause 5s` | How long the self-test holds still at each point worth a screenshot |

Give them to the program. If you installed Honeycrisp:

```powershell
& "$env:LOCALAPPDATA\Programs\Honeycrisp\honeycrisp.exe" --preview
```

If you built it from source:

```powershell
.\bin\honeycrisp.exe --preview
```

## Starting it twice

Only one Honeycrisp runs at a time. What a second start does depends on the switch.

| You run | And |
| :--- | :--- |
| `honeycrisp.exe` | The copy that's already running opens its panel |
| `honeycrisp.exe --quit` | The copy that's already running pauses the music and quits |

With `--quit` and nothing running, there's nobody to tell, and it exits.

## Preview

With `--preview` the interface behaves as if you were signed in. Search works, the charts in Discover work, and songs play as 30-second previews. Playlists and lyrics need an account and stay empty.

## The self-test

`--selftest` starts the whole app off screen and muted, and needs the network but no account. It uses folders of its own and starts from the default settings, so it leaves your settings and your sign-in alone. It turns `--preview` on by itself. A run that passes ends like this, with an exit code of 0:

```text
SELFTEST PASS
```

## From the scripts

If you built from source, `run-dev.ps1` passes these for you.

| Script switch | The same as |
| :--- | :--- |
| `.\run-dev.ps1 -Preview` | `--preview` |
| `.\run-dev.ps1 -Log` | `--verbose` |
| `.\run-dev.ps1 -ShowPlayer` | `--show-player` |
| `.\run-dev.ps1 -SelfTest` | `--selftest` |

> [!NOTE]
> `run-dev.ps1` makes a build with a console, so the log shows in the window you started it from. The release build from `run.ps1` has no console, and its log goes only to the file.

## Goes with

- [Getting it](../getting-it.md)
- [When something's wrong](troubleshooting.md)
- [Settings](settings.md)
