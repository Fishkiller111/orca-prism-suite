[CmdletBinding()]
param(
  [string]$InstallDir = "",
  [string]$AppSupportDir = "",
  [switch]$KeepConfig,
  [switch]$Quiet
)

$ErrorActionPreference = "Continue"

if ([string]::IsNullOrWhiteSpace($InstallDir)) {
  if (-not [string]::IsNullOrWhiteSpace($env:ORCA_PRISM_WIN_APP_DIR)) {
    $InstallDir = $env:ORCA_PRISM_WIN_APP_DIR
  } else {
    $InstallDir = Join-Path $env:LOCALAPPDATA "Orca Prism"
  }
}
if ([string]::IsNullOrWhiteSpace($AppSupportDir)) {
  if (-not [string]::IsNullOrWhiteSpace($env:ORCA_PRISM_APP_SUPPORT)) {
    $AppSupportDir = $env:ORCA_PRISM_APP_SUPPORT
  } elseif (-not [string]::IsNullOrWhiteSpace($env:ORCA_PRISM_HOME)) {
    $AppSupportDir = $env:ORCA_PRISM_HOME
  } else {
    $AppSupportDir = Join-Path $env:APPDATA "orca-prism"
  }
}

$CliEntry = Join-Path $AppSupportDir "bin\orca-prism.mjs"
if (Test-Path $CliEntry) {
  $NodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($NodeCmd) {
    if (-not $Quiet) { Write-Host "==> Removing Orca Prism runtime from live Orca CDP pages (if any)..." }
    $env:ORCA_PRISM_HOME = $AppSupportDir
    $env:ORCA_PRISM_APP_SUPPORT = $AppSupportDir
    & $NodeCmd.Source $CliEntry remove 2>$null | Out-Null
  }
}

# Stop only the Orca Prism daemon process (NEVER kill host GUI Orca.exe)
$LockFile = Join-Path $AppSupportDir "daemon.lock"
if (Test-Path $LockFile) {
  try {
    $LockData = Get-Content -Raw -LiteralPath $LockFile | ConvertFrom-Json
    $DaemonPid = [int]$LockData.pid
    if ($DaemonPid -gt 0) {
      $ProcInfo = Get-CimInstance Win32_Process -Filter "ProcessId=$DaemonPid" -ErrorAction SilentlyContinue
      if ($ProcInfo) {
        $Cmd = [string]$ProcInfo.CommandLine
        if ($Cmd -match 'orca-prism' -or $Cmd -match 'daemon\.mjs') {
          Stop-Process -Id $DaemonPid -Force -ErrorAction SilentlyContinue
        }
      }
    }
  } catch {}
}

try {
  $AllProcs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    ($_.CommandLine -match 'orca-prism\.mjs\s+watch') -and ($_.CommandLine -notmatch '--type=')
  }
  foreach ($p in $AllProcs) {
    if ($p.ProcessId -and $p.ProcessId -ne $PID) {
      Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    }
  }
} catch {}

# Remove Run registry autostart entry
$RunKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run"
if (Test-Path $RunKey) {
  Remove-ItemProperty -Path $RunKey -Name "OrcaPrismDaemon" -ErrorAction SilentlyContinue
}

# Remove shortcuts
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$StartMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
foreach ($lnk in @(
  (Join-Path $DesktopDir "Orca Prism.lnk"),
  (Join-Path $StartMenuDir "Orca Prism.lnk"),
  (Join-Path $StartMenuDir "Orca Prism\Orca Prism.lnk")
)) {
  if (Test-Path $lnk) {
    Remove-Item -LiteralPath $lnk -Force -ErrorAction SilentlyContinue
  }
}
$StartSubDir = Join-Path $StartMenuDir "Orca Prism"
if ((Test-Path $StartSubDir) -and ((Get-ChildItem -LiteralPath $StartSubDir -Force | Measure-Object).Count -eq 0)) {
  Remove-Item -LiteralPath $StartSubDir -Force -ErrorAction SilentlyContinue
}

# Remove InstallDir only if it does NOT contain host Orca.exe
if ((Test-Path $InstallDir) -and -not (Test-Path (Join-Path $InstallDir "Orca.exe"))) {
  Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction SilentlyContinue
}

if (Test-Path $AppSupportDir) {
  if ($KeepConfig) {
    foreach ($item in @("bin", "src", "vendor", "icons", "backups", "package.json", "LICENSE", "NOTICE", ".runtime-version", "daemon.lock", "daemon.log", "update-state.json")) {
      $p = Join-Path $AppSupportDir $item
      if (Test-Path $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }
    }
  } else {
    Remove-Item -LiteralPath $AppSupportDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

if (-not $Quiet) {
  Write-Host "Orca Prism Suite completely uninstalled. Host Orca.exe was never modified."
}
