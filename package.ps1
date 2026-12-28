<#
.SYNOPSIS
    Builds the release version of Honeycrisp and its installer.

.DESCRIPTION
    Makes two files in bin\release:

        honeycrisp.exe                  the app, as run.ps1 builds it
        honeycrisp-amd64-installer.exe  the installer, with the app inside

    It builds in a folder of its own, so a Honeycrisp that is running from bin\ keeps running.
    Nothing is started and nothing is installed. To try the installer, run it.

    The installer installs for one account, with no administrator prompt, into
    %LOCALAPPDATA%\Programs\Honeycrisp. build\windows\nsis\project.nsi says what else it does.

    Signing: when HONEYCRISP_SIGN_SHA1 holds the SHA-1 thumbprint of a code signing certificate
    that signtool can reach, the app, the uninstaller and the installer are signed as they are
    packed (build\windows\nsis\sign.cmd). Without it they are not signed, and Windows warns
    whoever downloads the installer.

    The version comes from build\config.yml. The script stops if main.go or the files Wails
    writes from config.yml say another one; the README says how to change the version.

    Needs Go, Node.js, the Wails 3 command line (wails3) and NSIS 3 (makensis). NSIS is found
    in its usual folder when it is not on the PATH.

.PARAMETER SkipTests
    Do not run the Go unit tests first.

.EXAMPLE
    .\package.ps1
    Test, build the release version and make the installer.

.EXAMPLE
    $env:HONEYCRISP_SIGN_SHA1 = '<thumbprint>'; .\package.ps1
    The same, signed.
#>
[CmdletBinding()]
param(
    [switch] $SkipTests
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$outDir = Join-Path $root 'bin\release'
$exe = Join-Path $outDir 'honeycrisp.exe'
$installer = Join-Path $outDir 'honeycrisp-amd64-installer.exe'

function Assert-Tool([string] $Name, [string] $Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "'$Name' was not found on the PATH. $Hint"
    }
}

# Puts a tool's folder on this script's PATH when the tool is installed but not on it.
function Add-ToolFolder([string] $Name, [string[]] $Candidates) {
    if (Get-Command $Name -ErrorAction SilentlyContinue) { return }
    $found = @($Candidates | Where-Object { $_ } | ForEach-Object { Get-Item $_ -ErrorAction SilentlyContinue } |
            Sort-Object FullName -Descending | Select-Object -First 1)
    if ($found.Count -gt 0) { $env:PATH = $found[0].DirectoryName + ';' + $env:PATH }
}

# Reads one thing out of a file with a pattern whose first group is the thing.
function Read-Value([string] $File, [string] $Pattern) {
    $text = Get-Content -Raw -LiteralPath (Join-Path $root $File)
    $match = [regex]::Match($text, $Pattern, 'Multiline')
    if (-not $match.Success) { throw "Could not find the version in $File." }
    return $match.Groups[1].Value
}

# The version is written in five files. config.yml is the one to change; the others have to
# agree before anything is built, or the app, its file properties and the installer would each
# name a different version.
function Get-Version {
    $version = Read-Value 'build\config.yml' '^\s+version:\s*"([^"]+)"'
    $others = [ordered]@{
        'main.go'                            = '^var version = "([^"]+)"'
        'build\windows\info.json'            = '"ProductVersion":\s*"([^"]+)"'
        'build\windows\wails.exe.manifest'   = '<assemblyIdentity[^>]*\sversion="([^"]+)"'
        'build\windows\nsis\wails_tools.nsh' = '!define INFO_PRODUCTVERSION "([^"]+)"'
    }
    foreach ($file in $others.Keys) {
        $there = Read-Value $file $others[$file]
        if ($there -ne $version) {
            throw "The version is $version in build\config.yml but $there in $file. The README's 'Making the installer' says how to change it everywhere."
        }
    }
    return $version
}

function Get-Signer([string] $File) {
    $signature = Get-AuthenticodeSignature -LiteralPath $File
    if ($signature.Status -eq 'NotSigned') { return 'not signed' }
    if ($signature.Status -eq 'Valid') { return 'signed by ' + $signature.SignerCertificate.Subject }
    return "signature is $($signature.Status)"
}

Push-Location $root
try {
    Assert-Tool 'go' 'Install Go from https://go.dev/dl/.'
    Assert-Tool 'npm' 'Install Node.js from https://nodejs.org/.'
    Assert-Tool 'wails3' 'Install it with: go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0'
    Add-ToolFolder 'makensis' @("${env:ProgramFiles(x86)}\NSIS\makensis.exe", "$env:ProgramFiles\NSIS\makensis.exe")
    Assert-Tool 'makensis' 'Install NSIS 3 from https://nsis.sourceforge.io/Download, or with: winget install NSIS.NSIS'
    if ($env:HONEYCRISP_SIGN_SHA1) {
        Add-ToolFolder 'signtool' @("${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe")
        Assert-Tool 'signtool' 'HONEYCRISP_SIGN_SHA1 is set, and signing needs signtool, which comes with the Windows SDK.'
    }

    $version = Get-Version
    Write-Host "Packaging Honeycrisp $version"

    if (-not $SkipTests) {
        Write-Host 'Running the Go tests...'
        go test ./...
        if ($LASTEXITCODE -ne 0) { throw "The tests failed (exit code $LASTEXITCODE). Nothing was built." }
    }

    # Out with the last run's files, so a build that fails cannot pass off old ones as its own.
    foreach ($file in $exe, $installer) {
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file -Force }
    }

    Write-Host 'Building the release version and the installer...'
    wails3 package 'BIN_DIR=bin/release'
    if ($LASTEXITCODE -ne 0) { throw "The build failed (exit code $LASTEXITCODE)." }
    foreach ($file in $exe, $installer) {
        if (-not (Test-Path -LiteralPath $file)) { throw "The build finished, but there is nothing at $file." }
        $built = (Get-Item -LiteralPath $file).VersionInfo.ProductVersion
        if ($built -ne $version) { throw "$file says it is version '$built', not $version." }
    }

    Write-Host ''
    Write-Host "Honeycrisp $version is in $outDir"
    foreach ($file in $exe, $installer) {
        $item = Get-Item -LiteralPath $file
        Write-Host ''
        Write-Host ("  {0}  ({1:N1} MB, {2})" -f $item.Name, ($item.Length / 1MB), (Get-Signer $file))
        Write-Host ("  SHA-256 {0}" -f (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLower())
    }
    if (-not $env:HONEYCRISP_SIGN_SHA1) {
        Write-Host ''
        Write-Host 'Not signed: HONEYCRISP_SIGN_SHA1 is not set. Windows will warn whoever downloads this installer.'
    }
}
finally {
    Pop-Location
}
