<#
.SYNOPSIS
    Starts the Zayto Expo development server for both desktop localhost and mobile devices.

.DESCRIPTION
    Verifies Node.js/npm availability, installs mobile dependencies if missing,
    detects the primary LAN IPv4 address (skipping virtual adapters), and launches
    the Expo Metro dev server so both desktop (http://localhost:<port>) and mobile
    devices on the same network (Expo Go QR or http://<lan-ip>:<port>) can connect.

.PARAMETER Port
    Port for the Metro dev server. Defaults to 8081.

.PARAMETER HostMode
    Expo host mode: 'lan' (default, works on desktop localhost + mobile on same Wi-Fi),
    'tunnel' (works across networks or behind strict firewalls), or 'localhost' (PC / USB adb reverse only).

.PARAMETER HostIp
    Optional explicit LAN IPv4 address for REACT_NATIVE_PACKAGER_HOSTNAME when using 'lan' mode.

.PARAMETER Web
    Automatically open the app in the desktop web browser on startup.

.PARAMETER Clear
    Clears the Expo/Metro bundler cache before starting.

.PARAMETER Install
    Forces npm install in the mobile directory before starting.

.EXAMPLE
    .\start-localhost.ps1

.EXAMPLE
    .\start-localhost.ps1 -HostMode tunnel

.EXAMPLE
    .\start-localhost.ps1 -Web -Clear -Port 8082
#>
[CmdletBinding()]
param(
    [int]$Port = 8081,
    [ValidateSet("lan", "tunnel", "localhost")]
    [string]$HostMode = "localhost",
    [string]$HostIp = "",
    [switch]$Web,
    [switch]$Clear,
    [switch]$Install
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Get-PrimaryLanIPv4 {
    try {
        $route = Get-NetRoute -DestinationPrefix "0.0.0.0/0" -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Sort-Object RouteMetric, InterfaceMetric |
            Select-Object -First 1
        if ($route) {
            $ip = Get-NetIPAddress -InterfaceIndex $route.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
                Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } |
                Select-Object -First 1
            if ($ip) {
                return $ip.IPAddress
            }
        }
    }
    catch {
        # Fallback below if NetTCPIP cmdlets are unavailable
    }

    return $null
}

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

    $expoArgs = @("expo", "start", "--port", "$Port")

    switch ($HostMode) {
        "lan" {
            $resolvedIp = if ($HostIp) { $HostIp } else { Get-PrimaryLanIPv4 }
            if ($resolvedIp) {
                $env:REACT_NATIVE_PACKAGER_HOSTNAME = $resolvedIp
                Write-Host "[zayto] Desktop URL: http://localhost:$Port" -ForegroundColor Green
                Write-Host "[zayto] Mobile URL (same Wi-Fi/LAN): http://${resolvedIp}:$Port" -ForegroundColor Green
                Write-Host "[zayto] Expo Go LAN host: $resolvedIp (if phone cannot connect, allow port $Port in Windows Firewall or use -HostMode tunnel)" -ForegroundColor Yellow
            }
            else {
                Remove-Item Env:REACT_NATIVE_PACKAGER_HOSTNAME -ErrorAction SilentlyContinue
                Write-Host "[zayto] Starting in LAN mode (auto-detecting host IP)..." -ForegroundColor Green
            }
            $expoArgs += "--lan"
        }
        "tunnel" {
            Remove-Item Env:REACT_NATIVE_PACKAGER_HOSTNAME -ErrorAction SilentlyContinue
            Write-Host "[zayto] Starting in Tunnel mode (works across networks and firewalls)" -ForegroundColor Green
            $expoArgs += "--tunnel"
        }
        "localhost" {
            $env:REACT_NATIVE_PACKAGER_HOSTNAME = "localhost"
            Write-Host "[zayto] Starting in Localhost-only mode: http://localhost:$Port" -ForegroundColor Green
            $expoArgs += "--localhost"
        }
    }

    if ($Web) {
        $expoArgs += "--web"
    }
    if ($Clear) {
        $expoArgs += "--clear"
    }

    Write-Host "[zayto] Command: npx $($expoArgs -join ' ')" -ForegroundColor DarkGray

    & npx @expoArgs
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
