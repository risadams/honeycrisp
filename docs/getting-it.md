# Getting it

Honeycrisp comes as an installer. If you'd rather, you can [build it from its source](#build-it-from-source).

## What you need

- Windows 11, the only version it's been run on. The WebView2 runtime it uses comes with Windows 11.
- A 64-bit Intel or AMD PC. There's no build for Arm.

## Install it

1. Download [honeycrisp-amd64-installer.exe](https://github.com/risadams/honeycrisp/releases/latest/download/honeycrisp-amd64-installer.exe), the installer of the newest release.
2. Run it. It installs for your account only, so Windows doesn't ask for an administrator.
3. On its last page, leave **Start Honeycrisp** ticked and click **Finish**.

An apple appears by the clock, and the taskbar says "Sign in to Apple Music".

![The bar on a taskbar before you sign in, saying Sign in to Apple Music](img/taskbar-signin-light.webp#gh-light-mode-only)
![The bar on a taskbar before you sign in, saying Sign in to Apple Music](img/taskbar-signin-dark.webp#gh-dark-mode-only)

Click it, then choose **Sign in**. [Signing in](signing-in.md) has the rest.

> [!NOTE]
> Windows may stop the installer with "Windows protected your PC", as it does with a program it hasn't seen much of. To go on, choose **More info**, then **Run anyway**. Each release's page on [GitHub](https://github.com/risadams/honeycrisp/releases) gives the SHA-256 of its files, if you'd like to check your download first.

Honeycrisp goes into `%LOCALAPPDATA%\Programs\Honeycrisp`, unless you pick another folder, and into the Start menu. There's no desktop shortcut.

## Stopping it, and starting it again

- To stop Honeycrisp, right-click the apple and choose **Quit Honeycrisp**.
- To start it again, choose **Honeycrisp** in the Start menu.
- To have it start by itself, tick **Start with Windows** in [Settings](reference/settings.md).

Only one Honeycrisp runs at a time. Starting it a second time opens the panel of the copy that's already running.

## Getting a newer version

There's no automatic update. Download the newer installer and run it. It asks a Honeycrisp that's running to quit, replaces it, and keeps your settings and your sign-in.

## Removing it

In Windows Settings, open **Apps**, then **Installed apps**. Find Honeycrisp there and choose **Uninstall**.

The uninstaller asks whether to also remove your settings and your Apple Music sign-in. Choose **No** if you plan to install Honeycrisp again. [Privacy](reference/privacy.md) says what those are and where they're kept.

## Build it from source

Besides Windows 11 you need:

- [Go](https://go.dev/dl/) 1.26 or later.
- [Node.js](https://nodejs.org/) 22.12 or later. In the 20 line, 20.19 or later also works.
- Git, to fetch the source.
- The Wails 3 command line, version 3.1.0:

```powershell
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
```

Then fetch the source and run the script:

```powershell
git clone https://github.com/risadams/honeycrisp.git
cd honeycrisp
.\run.ps1
```

The script installs the frontend's packages, builds the release version as `bin\honeycrisp.exe`, starts it and ends. To start it again without building, run `bin\honeycrisp.exe`.

If PowerShell refuses to run scripts, start it this way:

```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

For a newer version, fetch the new source and run the script again. It asks the running copy to quit, builds, and starts the new one:

```powershell
git pull
.\run.ps1
```

> [!NOTE]
> `run.ps1` and `run-dev.ps1` both build to `bin\honeycrisp.exe`, so each replaces the other's build.

## Without a subscription

Start Honeycrisp with `--preview` and it skips sign-in. Search and the charts in Discover work, and songs play as 30-second previews. Playlists and lyrics need an account and stay empty.

Quit Honeycrisp first if it's running, then:

```powershell
& "$env:LOCALAPPDATA\Programs\Honeycrisp\honeycrisp.exe" --preview
```

From the source, `.\run-dev.ps1 -Preview` does the same with a test build.

Next: [Signing in](signing-in.md).
