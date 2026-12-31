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

function Assert-PrismDirectory([string]$Directory, [switch]$App) {
  $ErrorActionPreference = "Stop"
  if ($Directory -notmatch '^[A-Za-z]:[\\/]' -or $Directory -match '(^|[\\/])\.\.?([\\/]|$)') {
    throw "Refusing ambiguous directory: $Directory"
  }
  $full = [IO.Path]::GetFullPath($Directory).TrimEnd('\')
  if ($full -eq [IO.Path]::GetPathRoot($full).TrimEnd('\') -or $full -eq $HOME -or $full -eq $env:USERPROFILE) {
    throw "Refusing root or home directory: $Directory"
  }
  if (-not (Test-Path -LiteralPath $full)) { return }
  $root = Get-Item -LiteralPath $full -Force
  if (-not $root.PSIsContainer -or $root.FullName.TrimEnd('\') -ne $full) {
    throw "Refusing noncanonical directory: $Directory"
  }
  for ($parent = $root; $parent; $parent = $parent.Parent) {
    if (($parent.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        (Test-Path -LiteralPath (Join-Path $parent.FullName "Orca.exe"))) {
      throw "Refusing link or host directory: $Directory"
    }
  }
  $pending = [Collections.Generic.Stack[IO.DirectoryInfo]]::new()
  $pending.Push($root)
  while ($pending.Count) {
    foreach ($child in (Get-ChildItem -LiteralPath $pending.Pop().FullName -Force)) {
      if (($child.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $child.Name -eq "Orca.exe") {
        throw "Refusing linked or host content: $($child.FullName)"
      }
      if ($child.PSIsContainer) { $pending.Push($child) }
    }
  }
  $runtime = $full
  $dirs = @("bin", "src", "vendor", "themes", "icons", "backups")
  $files = @("package.json", "LICENSE", "NOTICE", ".runtime-version", "config.json", "daemon.lock", "daemon.log", "update-state.json")
  if ($App) {
    $runtime = Join-Path $full "runtime"
    $dirs = @("runtime")
    $files = @("OrcaPrism.exe", ".prism-installed", "install-win.ps1", "uninstall-win.ps1", "install.bat", "uninstall.bat", "README-Windows.txt")
  }
  foreach ($item in (Get-ChildItem -LiteralPath $full -Force)) {
    if ($item.PSIsContainer -and $dirs -contains $item.Name) { continue }
    if (-not $item.PSIsContainer -and ($files -contains $item.Name -or ($App -and $item.Name -match '^unins\d{3}\.(exe|dat|msg)$'))) { continue }
    throw "Refusing mixed directory. Unknown item: $($item.FullName)"
  }
  if ($App) {
    foreach ($item in (Get-ChildItem -LiteralPath $runtime -Force)) {
      if ($item.PSIsContainer -and $item.Name -in @("bin", "src", "vendor", "launcher", "assets")) { continue }
      if (-not $item.PSIsContainer -and $item.Name -in @("package.json", "VERSION", "LICENSE", "NOTICE")) { continue }
      throw "Refusing mixed runtime. Unknown item: $($item.FullName)"
    }
  }
  if (-not (Test-Path -LiteralPath (Join-Path $runtime "bin\orca-prism.mjs") -PathType Leaf) -or
      -not (Test-Path -LiteralPath (Join-Path $runtime "package.json") -PathType Leaf) -or
      (Get-Content -LiteralPath (Join-Path $runtime "package.json") -Encoding UTF8 -Raw | ConvertFrom-Json).name -ne "orca-prism-suite") {
    throw "Cannot verify Orca Prism ownership: $Directory"
  }
}

Assert-PrismDirectory $InstallDir -App
Assert-PrismDirectory $AppSupportDir

$CliEntry = Join-Path $AppSupportDir "bin\orca-prism.mjs"
if (Test-Path -LiteralPath $CliEntry) {
  $NodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($NodeCmd) {
    if (-not $Quiet) { Write-Host "==> Removing Orca Prism runtime from live Orca CDP pages (if any)..." }
    $env:ORCA_PRISM_HOME = $AppSupportDir
    $env:ORCA_PRISM_APP_SUPPORT = $AppSupportDir
    & $NodeCmd.Source $CliEntry remove 2>$null | Out-Null
  }
}

# Only stop the locked watcher for this installation. Never scan other instances.
function Test-PrismWatch($ProcessInfo, [string]$CliEntry) {
  if ($ProcessInfo.Name -notin @("node.exe", "Orca.exe")) { return $false }
  $cli = [regex]::Escape([IO.Path]::GetFullPath($CliEntry))
  $arg = if ($CliEntry -match '\s') { '"' + $cli + '"' } else { '(?:"' + $cli + '"|' + $cli + ')' }
  $pattern = '^\s*(?:"[^"]+"|[^"\s]+)\s+' + $arg + '\s+(?:"watch"|watch)(?:\s|$)'
  return ([string]$ProcessInfo.CommandLine -match $pattern)
}

$LockFile = Join-Path $AppSupportDir "daemon.lock"
if (Test-Path -LiteralPath $LockFile) {
  $ErrorActionPreference = "Stop"
  $LockData = Get-Content -Raw -LiteralPath $LockFile | ConvertFrom-Json
  $DaemonPid = [int]$LockData.pid
  if ($DaemonPid -le 0 -or $DaemonPid -eq $PID) { throw "Invalid Orca Prism daemon PID" }
  $target = Get-Process -Id $DaemonPid -ErrorAction SilentlyContinue
  if ($target) {
    # Pin the process handle before checking its command line to avoid PID reuse.
    $null = $target.Handle
    $info = Get-CimInstance Win32_Process -Filter "ProcessId=$DaemonPid" -ErrorAction Stop
    if (-not (Test-PrismWatch $info $CliEntry) -or $target.HasExited -or
        $target.StartTime.ToUniversalTime() -gt ([DateTimeOffset]::Parse($LockData.startedAt)).UtcDateTime) {
      throw "Cannot verify Orca Prism watch process $DaemonPid"
    }
    $target.Kill()
    if (-not $target.WaitForExit(2500)) { throw "Orca Prism watch did not exit" }
  }
  $ErrorActionPreference = "Continue"
}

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

# Recheck both trees immediately before recursive removal.
Assert-PrismDirectory $InstallDir -App
Assert-PrismDirectory $AppSupportDir
if (Test-Path -LiteralPath $InstallDir) {
  Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction Stop
}

if (Test-Path -LiteralPath $AppSupportDir) {
  if ($KeepConfig) {
    foreach ($item in @("bin", "src", "vendor", "icons", "backups", "package.json", "LICENSE", "NOTICE", ".runtime-version", "daemon.lock", "daemon.log", "update-state.json")) {
      $p = Join-Path $AppSupportDir $item
      if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction Stop }
    }
  } else {
    Remove-Item -LiteralPath $AppSupportDir -Recurse -Force -ErrorAction Stop
  }
}

if (-not $Quiet) {
  Write-Host "Orca Prism Suite completely uninstalled. Host Orca.exe was never modified."
}
