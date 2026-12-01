<#
.SYNOPSIS
    Starts the Zayto Expo development server on localhost.

.DESCRIPTION
    Verifies Node.js/npm availability, installs mobile dependencies if missing,
    and launches the Expo Metro dev server bound to localhost.

.PARAMETER Port
    Port for the Metro dev server. Defaults to 8081.

.PARAMETER Clear
    Clears the Expo/Metro bundler cache before starting.

.PARAMETER NoWeb
    Starts the localhost dev server without automatically opening the web browser.

.PARAMETER Install
    Forces npm install in the mobile directory before starting.

.EXAMPLE
    .\start-localhost.ps1

.EXAMPLE
    .\start-localhost.ps1 -Clear -Port 8082
#>
[CmdletBinding()]
param(
    [int]$Port = 8081,
    [switch]$Clear,
    [switch]$NoWeb,
    [switch]$Install
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = $PSScriptRoot
$MobileDir = Join-Path $RepoRoot "mobile"

if (-not (Test-Path $MobileDir)) {
    Write-Error "Mobile directory not found at: $MobileDir"
    exit 1
}

foreach ($tool in @("node", "npm", "npx")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        Write-Error "Required tool '$tool' was not found on PATH. Please install Node.js."
        exit 1
    }
}

Push-Location $MobileDir
try {
    $NodeModulesDir = Join-Path $MobileDir "node_modules"
    if ($Install -or -not (Test-Path $NodeModulesDir)) {
        Write-Host "[zayto] Installing npm dependencies in $MobileDir..." -ForegroundColor Cyan
        npm install
        if ($LASTEXITCODE -ne 0) {
            exit $LASTEXITCODE
        }
    }

    $env:REACT_NATIVE_PACKAGER_HOSTNAME = "localhost"

    $expoArgs = @("expo", "start", "--localhost", "--port", "$Port")
    if (-not $NoWeb) {
        $expoArgs += "--web"
    }
    if ($Clear) {
        $expoArgs += "--clear"
    }

    Write-Host "[zayto] Starting Expo dev server on http://localhost:$Port" -ForegroundColor Green
    Write-Host "[zayto] Command: npx $($expoArgs -join ' ')" -ForegroundColor DarkGray

    & npx @expoArgs
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
