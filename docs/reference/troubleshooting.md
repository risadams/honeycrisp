# When something's wrong

Find what you're seeing below. Each one has a likely cause and something to try.

## Starting up

**Windows stops the installer with "Windows protected your PC".** Windows does this with a program it hasn't seen much of. Choose **More info**, then **Run anyway**.

**The installer says Honeycrisp couldn't be replaced.** The copy that's running didn't quit in time. Right-click the apple, choose **Quit Honeycrisp**, and run the installer again.

**The installer says it can't be installed on the current Windows architecture.** Your PC has an Arm processor, and there's no build for Arm.

**PowerShell won't run the build script.** Your machine blocks scripts. Start it this way instead:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

**The build script says a tool was not found on the PATH.** It needs Go, Node.js and the Wails 3 command line. [Getting it](../getting-it.md) lists the versions.

**The panel says "Starting Apple Music" and stays that way.** The Apple Music page hasn't answered. After twenty seconds the panel says "Still trying to reach Apple Music. Check your connection; Honeycrisp will keep trying." It does: it loads the page again every 45 seconds until it gets an answer.

**The bar says "Sign in to Apple Music".** You're signed out. See [Signing in](../signing-in.md).

## The bar is missing

- Something is full screen, or presentation mode is on. The bar comes back when it ends. See [Full screen and presentations](../guide/full-screen.md).
- **Lives in** is set to **The tray**. Right-click the apple by the clock and choose **Show on the taskbar**.
- The taskbar has hidden itself. The bar returns with it.

If you can't see the apple either, Windows may be keeping it among its hidden icons, behind the arrow at the left of the tray.

## In the panel

| It says | What happened | Try |
| :--- | :--- | :--- |
| "That didn't load." | Apple Music didn't send the list | **Try again**, under the message |
| "That didn't play." | Apple Music wouldn't start the song, album or station | Pick it again, or pick something else |
| "Favorites didn't change." | Apple Music didn't take the heart, and it went back to what it was | Click the heart again |
| "The search didn't go through." | Apple Music didn't answer the search | **Try again**, under the message |
| "No synced lyrics for this song." | Apple Music has no lyrics for it | Nothing to fix. See [Lyrics](../guide/lyrics.md) |
| "Nothing to suggest yet. Play a few songs and look again." | Discover came back empty | **Try again** after playing something |

If several of these show at once, check your connection first.

## In Settings

**"Windows would not change the startup entry."** Windows refused to add or remove Honeycrisp from the programs it starts. The tick goes back to what Windows will really do.

## Sending a report

1. Open [Settings](settings.md) and choose **Copy diagnostics**. The report holds times and error codes, and nothing about your songs or your account.
2. Paste it into a new issue on [the issues page](https://github.com/risadams/honeycrisp/issues), and say what you did and what you saw.

For more detail, the log is at `%LOCALAPPDATA%\Honeycrisp\honeycrisp.log`. It starts afresh once it passes a megabyte. Starting Honeycrisp with `--verbose` logs more, including what the Apple Music page reports. See [Command-line switches](switches.md).

> [!WARNING]
> A log made with `--verbose` can name the songs you played. Read it before you share it.

## Goes with

- [What it doesn't do](limits.md)
- [Settings](settings.md)
- [Command-line switches](switches.md)
