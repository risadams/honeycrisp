<#
.SYNOPSIS
    Builds the release version of Honeycrisp and starts it.

.DESCRIPTION
    Makes the production build (bin\honeycrisp.exe: optimised, with no console window) and
    starts it the way a shortcut would. The script then ends, and Honeycrisp keeps running by
    the clock. Quit it from the tray icon's menu.

    Only one Honeycrisp runs at a time, so a copy that is already running is asked to quit
    first.

    The release build has no console, so its log goes only to
    %LOCALAPPDATA%\Honeycrisp\honeycrisp.log.

    For testing, use run-dev.ps1 instead: its build shows the log in this window and takes
    switches such as -Preview and -SelfTest. Both scripts build to the same file, so
    "run-dev.ps1 -SkipBuild" after this script runs the release build.

    Needs Go, Node.js and the Wails 3 command line (wails3) on the PATH.

.EXAMPLE
    .\run.ps1
    Build the release version and start it.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$exe = Join-Path $root 'bin\honeycrisp.exe'
$log = Join-Path $env:LOCALAPPDATA 'Honeycrisp\honeycrisp.log'

function Assert-Tool([string] $Name, [string] $Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "'$Name' was not found on the PATH. $Hint"
    }
}

# Asks a running Honeycrisp to quit and waits for it to let go of its file, which the build is
# about to replace.
function Stop-Honeycrisp {
    $running = @(Get-Process -Name 'honeycrisp' -ErrorAction SilentlyContinue)
    if ($running.Count -eq 0 -or -not (Test-Path $exe)) { return }
    Write-Host 'Asking the running Honeycrisp to quit...'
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
    Assert-Tool 'npm' 'Install Node.js from https://nodejs.org/.'
    Assert-Tool 'wails3' 'Install it with: go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0'

    Stop-Honeycrisp
    Write-Host 'Building the release version...'
    wails3 build
    if ($LASTEXITCODE -ne 0) { throw "The build failed (exit code $LASTEXITCODE)." }
    if (-not (Test-Path $exe)) { throw "The build finished, but there is nothing at $exe." }

    $app = Start-Process -FilePath $exe -PassThru
    # Give it a moment: a copy that falls over at once should not be reported as running.
    if ($app.WaitForExit(2500)) {
        throw "Honeycrisp stopped right after it started (exit code $($app.ExitCode)). Its log is at $log."
    }
    Write-Host "Honeycrisp is running (process $($app.Id)). Look for the apple by the clock; quit from its menu."
}
finally {
    Pop-Location
}
