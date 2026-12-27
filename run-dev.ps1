<#
.SYNOPSIS
    Builds Honeycrisp and runs it, for testing.

.DESCRIPTION
    Makes a development build (bin\honeycrisp.exe, with a console so the log shows here) and
    starts it. Close it from the tray icon's menu, or with Ctrl+C in this window.

    Only one Honeycrisp runs at a time, so a copy that is already running is asked to quit
    first. That includes an installed copy, if you have one open.

    Needs Go, Node.js and the Wails 3 command line (wails3) on the PATH.

.PARAMETER Preview
    Use the app without signing in. Search and playback work, with 30-second previews;
    playlists and lyrics need an account and stay empty.

.PARAMETER ShowPlayer
    Keep the Apple Music page on screen instead of out of sight, to watch what it does.

.PARAMETER Log
    Log more, including every report from the Apple Music page. The log is also written to
    %LOCALAPPDATA%\Honeycrisp\honeycrisp.log.

.PARAMETER SelfTest
    Run the end-to-end check instead of the app: it starts everything off screen and muted,
    searches from the panel, plays a preview, pauses from the bar, opens an album from
    Discover, plays it shuffled and in order, and changes settings, then exits with 0 if
    every step passed. Needs the network but no account, and leaves your own
    settings and sign-in alone.

.PARAMETER Test
    Run the Go unit tests and stop.

.PARAMETER Live
    Run under "wails3 dev" instead: the app restarts when Go files change and the windows
    reload when frontend files change. The other switches do not apply in this mode.

.PARAMETER SkipBuild
    Run the last build as it is.

.EXAMPLE
    .\run-dev.ps1
    Build and run.

.EXAMPLE
    .\run-dev.ps1 -Preview -Log
    Try the interface without an Apple account, with a detailed log.

.EXAMPLE
    .\run-dev.ps1 -SelfTest
    Build, then run the automated check.
#>
[CmdletBinding()]
param(
    [switch] $Preview,
    [switch] $ShowPlayer,
    [switch] $Log,
    [switch] $SelfTest,
    [switch] $Test,
    [switch] $Live,
    [switch] $SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$exe = Join-Path $root 'bin\honeycrisp.exe'

function Assert-Tool([string] $Name, [string] $Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "'$Name' was not found on the PATH. $Hint"
    }
}

# Asks a running Honeycrisp to quit and waits for this build's copy to let go of its file.
function Stop-Honeycrisp {
    $running = @(Get-Process -Name 'honeycrisp' -ErrorAction SilentlyContinue)
    if ($running.Count -eq 0 -or -not (Test-Path $exe)) { return }
    Write-Host 'Asking the running Honeycrisp to quit...'
    # Start-Process, not "& $exe": with $ErrorActionPreference at Stop, Windows PowerShell 5.1
    # turns anything a program writes to its error stream into a script-ending error.
    $ask = Start-Process -FilePath $exe -ArgumentList '--quit' -WindowStyle Hidden -PassThru
    $ask.WaitForExit(8000) | Out-Null
    foreach ($process in $running) {
        if (-not $process.WaitForExit(8000)) {
            throw "Honeycrisp (process $($process.Id)) is still running. Quit it from its tray icon and try again."
        }
    }
}

Push-Location $root
try {
    Assert-Tool 'go' 'Install Go from https://go.dev/dl/.'

    if ($Test) {
        go test ./...
        exit $LASTEXITCODE
    }

    Assert-Tool 'npm' 'Install Node.js from https://nodejs.org/.'
    Assert-Tool 'wails3' 'Install it with: go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0'

    if ($Live) {
        Stop-Honeycrisp
        wails3 task dev
        exit $LASTEXITCODE
    }

    # Always start afresh: a second copy would only open the first one's panel and exit.
    Stop-Honeycrisp
    if (-not $SkipBuild) {
        Write-Host 'Building...'
        wails3 task build DEV=true
        if ($LASTEXITCODE -ne 0) { throw "The build failed (exit code $LASTEXITCODE)." }
    }
    if (-not (Test-Path $exe)) { throw "There is no build at $exe. Run without -SkipBuild first." }

    $flags = @()
    if ($Preview) { $flags += '--preview' }
    if ($ShowPlayer) { $flags += '--show-player' }
    if ($Log) { $flags += '--verbose' }
    if ($SelfTest) { $flags += '--selftest' }

    if (-not $SelfTest) {
        Write-Host 'Starting Honeycrisp. Look for the apple by the clock; quit from its menu or press Ctrl+C here.'
    }
    & $exe @flags
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
