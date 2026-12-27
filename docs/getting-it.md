# Getting it

There's no installer in version 0.1.0. You build Honeycrisp from its source, and one script does the building and starts it.

## What you need

- Windows 11, the only version it's been run on. The WebView2 runtime it uses comes with Windows 11.
- [Go](https://go.dev/dl/) 1.26 or later.
- [Node.js](https://nodejs.org/) 22.12 or later. In the 20 line, 20.19 or later also works.
- Git, to fetch the source.
- The Wails 3 command line, version 3.1.0:

```powershell
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

## Build it and start it

```powershell
git clone https://github.com/risadams/honeycrisp.git
cd honeycrisp
.\run.ps1
```

The script installs the frontend's packages, builds the release version as `bin\honeycrisp.exe`, starts it and ends. An apple appears by the clock, and the taskbar says "Sign in to Apple Music".

![The bar on a taskbar before you sign in, saying Sign in to Apple Music](img/taskbar-signin-light.webp#gh-light-mode-only)
![The bar on a taskbar before you sign in, saying Sign in to Apple Music](img/taskbar-signin-dark.webp#gh-dark-mode-only)

Click it, then choose **Sign in**. [Signing in](signing-in.md) has the rest.

## If PowerShell refuses to run scripts

Start the script this way:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

## Without a subscription

`.\run-dev.ps1 -Preview` runs a test build that skips sign-in. Search and the charts in Discover work, and songs play as 30-second previews. Playlists and lyrics need an account and stay empty.

## Stopping it, and starting it again

- To stop Honeycrisp, right-click the apple and choose **Quit Honeycrisp**.
- To start it again without building, run `bin\honeycrisp.exe`.
- To have it start by itself, tick **Start with Windows** in [Settings](reference/settings.md).

Only one Honeycrisp runs at a time. Starting it a second time opens the panel of the copy that's already running.

## Getting a newer version

There's no automatic update. Fetch the new source and run the script again. It asks the running copy to quit, builds, and starts the new one:

```powershell
git pull
.\run.ps1
```

> [!NOTE]
> `run.ps1` and `run-dev.ps1` both build to `bin\honeycrisp.exe`, so each replaces the other's build.

Next: [Signing in](signing-in.md).
