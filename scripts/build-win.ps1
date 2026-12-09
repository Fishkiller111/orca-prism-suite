[CmdletBinding()]
param(
  [string]$Version = "",
  [string]$OutDir = "",
  [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir

if ([string]::IsNullOrWhiteSpace($Version)) {
  $Pkg = Get-Content -Raw -LiteralPath (Join-Path $RepoRoot "package.json") | ConvertFrom-Json
  $Version = [string]$Pkg.version
}
$Version = $Version.TrimStart('v')
if ([string]::IsNullOrWhiteSpace($Version)) {
  throw "Could not determine build version from package.json"
}

if ([string]::IsNullOrWhiteSpace($OutDir)) {
  $OutDir = Join-Path $RepoRoot "dist"
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDirAbs = (Resolve-Path -LiteralPath $OutDir).Path

$WinIconsDir = Join-Path $OutDirAbs "win-icons"
New-Item -ItemType Directory -Force -Path $WinIconsDir | Out-Null

Add-Type -AssemblyName System.Drawing
function Convert-PngToIco256 {
  param([string]$PngPath, [string]$IcoPath)
  $srcImg = [System.Drawing.Image]::FromFile($PngPath)
  try {
    if ($srcImg.Width -le 256 -and $srcImg.Height -le 256) {
      $pngBytes = [System.IO.File]::ReadAllBytes($PngPath)
      $w = $srcImg.Width
      $h = $srcImg.Height
    } else {
      $bmp = New-Object System.Drawing.Bitmap(256, 256)
      try {
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.DrawImage($srcImg, 0, 0, 256, 256)
        $g.Dispose()
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngBytes = $ms.ToArray()
        $ms.Dispose()
        $w = 256
        $h = 256
      } finally {
        $bmp.Dispose()
      }
    }
  } finally {
    $srcImg.Dispose()
  }

  $fs = [System.IO.File]::Create($IcoPath)
  $bw = New-Object System.IO.BinaryWriter($fs)
  try {
    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]1)
    $bw.Write([Byte]($(if ($w -eq 256) { 0 } else { $w })))
    $bw.Write([Byte]($(if ($h -eq 256) { 0 } else { $h })))
    $bw.Write([Byte]0)
    $bw.Write([Byte]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]32)
    $bw.Write([UInt32]$pngBytes.Length)
    $bw.Write([UInt32]22)
    $bw.Write($pngBytes)
  } finally {
    $bw.Dispose()
    $fs.Dispose()
  }
}

Write-Host "==> Generating 256x256 .ico assets in $WinIconsDir"
$ThemeIconsDir = Join-Path $RepoRoot "src\themes\assets\icons"
Get-ChildItem -LiteralPath $ThemeIconsDir -Filter "*.png" | Where-Object { $_.Name -notlike "*-thumb.png" } | ForEach-Object {
  $icoName = [System.IO.Path]::GetFileNameWithoutExtension($_.Name) + ".ico"
  Convert-PngToIco256 -PngPath $_.FullName -IcoPath (Join-Path $WinIconsDir $icoName)
}
$PrimaryIconPng = Join-Path $ThemeIconsDir "obsidian.png"
if (-not (Test-Path $PrimaryIconPng)) { $PrimaryIconPng = Join-Path $RepoRoot "assets\icon.png" }
$OrcaPrismIco = Join-Path $WinIconsDir "OrcaPrism.ico"
Convert-PngToIco256 -PngPath $PrimaryIconPng -IcoPath $OrcaPrismIco

# Stage portable & installer folder
$StageDir = Join-Path $OutDirAbs "Orca-Prism-Windows"
if (Test-Path $StageDir) { Remove-Item -LiteralPath $StageDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null

# Compile OrcaPrism.exe (MinGW gcc + windres OR MSVC cl + rc)
$LauncherC = Join-Path $RepoRoot "launcher\win\launcher.c"
$LauncherRc = Join-Path $RepoRoot "launcher\win\launcher.rc"
$LauncherExe = Join-Path $StageDir "OrcaPrism.exe"

$BuildObjDir = Join-Path $OutDirAbs "win-obj"
if (Test-Path $BuildObjDir) { Remove-Item -LiteralPath $BuildObjDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $BuildObjDir | Out-Null
Copy-Item -LiteralPath $OrcaPrismIco -Destination (Join-Path $BuildObjDir "OrcaPrism.ico") -Force
Copy-Item -LiteralPath $LauncherRc -Destination (Join-Path $BuildObjDir "launcher.rc") -Force

$GccCmd = Get-Command gcc -ErrorAction SilentlyContinue
$WindresCmd = Get-Command windres -ErrorAction SilentlyContinue
if ($GccCmd -and $WindresCmd) {
  Write-Host "==> Compiling OrcaPrism.exe via MinGW gcc ($($GccCmd.Source))"
  $ResObj = Join-Path $BuildObjDir "launcher.res.o"
  & $WindresCmd.Source --include-dir $BuildObjDir (Join-Path $BuildObjDir "launcher.rc") -O coff -o $ResObj
  if ($LASTEXITCODE -ne 0) { throw "windres failed with exit code $LASTEXITCODE" }
  & $GccCmd.Source -O2 -Wall -Wextra -mwindows -DUNICODE -D_UNICODE $LauncherC $ResObj -o $LauncherExe -lcomdlg32 -lshell32 -ladvapi32 -luser32
  if ($LASTEXITCODE -ne 0) { throw "gcc failed with exit code $LASTEXITCODE" }
} else {
  $ClCmd = Get-Command cl.exe -ErrorAction SilentlyContinue
  $RcCmd = Get-Command rc.exe -ErrorAction SilentlyContinue
  if (-not ($ClCmd -and $RcCmd)) {
    throw "No Windows C compiler (gcc+windres or cl+rc) found in PATH."
  }
  Write-Host "==> Compiling OrcaPrism.exe via MSVC cl.exe ($($ClCmd.Source))"
  $ResFile = Join-Path $BuildObjDir "launcher.res"
  & $RcCmd.Source /i $BuildObjDir /fo $ResFile (Join-Path $BuildObjDir "launcher.rc")
  if ($LASTEXITCODE -ne 0) { throw "rc.exe failed with exit code $LASTEXITCODE" }
  & $ClCmd.Source /nologo /O2 /W3 /DUNICODE /D_UNICODE $LauncherC $ResFile /Fe:$LauncherExe /link /SUBSYSTEM:WINDOWS comdlg32.lib shell32.lib advapi32.lib user32.lib
  if ($LASTEXITCODE -ne 0) { throw "cl.exe failed with exit code $LASTEXITCODE" }
}

if (-not (Test-Path $LauncherExe)) {
  throw "Expected compiled executable missing: $LauncherExe"
}

# Verify PE Subsystem == 2 (IMAGE_SUBSYSTEM_WINDOWS_GUI)
$PeBytes = [System.IO.File]::ReadAllBytes($LauncherExe)
$PeOffset = [BitConverter]::ToInt32($PeBytes, 0x3C)
$OptOffset = $PeOffset + 24
$Subsystem = [BitConverter]::ToUInt16($PeBytes, $OptOffset + 68)
if ($Subsystem -ne 2) {
  throw "OrcaPrism.exe PE Subsystem must be 2 (WINDOWS_GUI), got $Subsystem"
}
Write-Host "==> Verified OrcaPrism.exe PE Subsystem=2 (WINDOWS_GUI)"

# Populate runtime/
$RuntimeDir = Join-Path $StageDir "runtime"
New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $RuntimeDir "launcher") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $RuntimeDir "assets") | Out-Null

foreach ($d in @("bin", "src", "vendor")) {
  Copy-Item -LiteralPath (Join-Path $RepoRoot $d) -Destination (Join-Path $RuntimeDir $d) -Recurse -Force
}
Copy-Item -LiteralPath (Join-Path $RepoRoot "assets\icon.png") -Destination (Join-Path $RuntimeDir "assets\icon.png") -Force
foreach ($f in @("package.json", "LICENSE", "NOTICE")) {
  Copy-Item -LiteralPath (Join-Path $RepoRoot $f) -Destination (Join-Path $RuntimeDir $f) -Force
}

$PkgPath = Join-Path $RuntimeDir "package.json"
$PkgObj = Get-Content -Raw -LiteralPath $PkgPath | ConvertFrom-Json
if ($PkgObj.version -ne $Version) {
  $PkgObj.version = $Version
  $pkgText = ($PkgObj | ConvertTo-Json -Depth 10) + "`n"
  [System.IO.File]::WriteAllText($PkgPath, $pkgText, [System.Text.UTF8Encoding]::new($false))
}

# Compute deterministic VERSION stamp (<version>+<hash12>)
$HashConcat = New-Object System.Text.StringBuilder
$FilesForHash = Get-ChildItem -LiteralPath $RuntimeDir -Recurse -File | Where-Object { $_.Name -ne "VERSION" } | Sort-Object FullName
foreach ($f in $FilesForHash) {
  $sha = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  [void]$HashConcat.Append($sha)
}
$Sha256Obj = [System.Security.Cryptography.SHA256]::Create()
$FinalHashBytes = $Sha256Obj.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($HashConcat.ToString()))
$FinalHashHex = ([BitConverter]::ToString($FinalHashBytes) -replace '-', '').ToLowerInvariant().Substring(0, 12)
$Sha256Obj.Dispose()
[System.IO.File]::WriteAllText((Join-Path $RuntimeDir "VERSION"), "$Version+$FinalHashHex`n", [System.Text.UTF8Encoding]::new($false))

# Copy Windows helper scripts into portable root
Copy-Item -LiteralPath (Join-Path $ScriptDir "install-win.ps1") -Destination (Join-Path $StageDir "install-win.ps1") -Force
Copy-Item -LiteralPath (Join-Path $ScriptDir "uninstall-win.ps1") -Destination (Join-Path $StageDir "uninstall-win.ps1") -Force

@"
@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-win.ps1" %*
"@ | Set-Content -LiteralPath (Join-Path $StageDir "install.bat") -Encoding ASCII

@"
@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall-win.ps1" %*
"@ | Set-Content -LiteralPath (Join-Path $StageDir "uninstall.bat") -Encoding ASCII

$ReadmeText = @"
Orca Prism Suite for Windows (v$Version)
========================================

Quick Start (Portable):
  1. Double-click OrcaPrism.exe (or run install.bat to add Desktop/Start Menu shortcuts + auto-start).
  2. OrcaPrism.exe never modifies Orca.exe; it runs the optical CDP daemon and launches Orca.exe with --remote-debugging-port=0.
  3. Zero Node.js prerequisite: if node.exe (>=22) is not installed, OrcaPrism.exe automatically uses Orca.exe with ELECTRON_RUN_AS_NODE=1.

User Data (100% preserved across upgrades):
  - %APPDATA%\orca-prism\config.json
  - %APPDATA%\orca-prism\themes\

Uninstall:
  - Run uninstall.bat (or Windows Settings -> Apps if installed via Orca-Prism-Windows-Setup.exe).
"@
[System.IO.File]::WriteAllText((Join-Path $StageDir "README-Windows.txt"), $ReadmeText, [System.Text.UTF8Encoding]::new($false))

# Build POSIX-forward-slash ZIP via System.IO.Compression.ZipFile
$ZipPath = Join-Path $OutDirAbs "Orca-Prism-Windows.zip"
if (Test-Path $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
Write-Host "==> Packaging $ZipPath"
function Add-DirToZipArchive {
  param(
    [System.IO.Compression.ZipArchive]$Zip,
    [string]$DirPath,
    [string]$Prefix
  )
  $items = Get-ChildItem -LiteralPath $DirPath -Force | Sort-Object Name
  foreach ($item in $items) {
    $entryPath = if ($Prefix) { "$Prefix/$($item.Name)" } else { $item.Name }
    if ($item.PSIsContainer) {
      Add-DirToZipArchive -Zip $Zip -DirPath $item.FullName -Prefix $entryPath
    } else {
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($Zip, $item.FullName, $entryPath, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  }
}

$ZipArchive = [System.IO.Compression.ZipFile]::Open($ZipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Add-DirToZipArchive -Zip $ZipArchive -DirPath $StageDir -Prefix "Orca-Prism-Windows"
} finally {
  $ZipArchive.Dispose()
}

# Self-verify ZIP layout (forward slashes, top-level Orca-Prism-Windows/OrcaPrism.exe + runtime)
$VerifyZip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
try {
  $EntryNames = @($VerifyZip.Entries | ForEach-Object { $_.FullName })
  if ($EntryNames | Where-Object { $_ -like '*\*' }) {
    throw "ZIP contains backslash entry names"
  }
  if ($EntryNames -notcontains 'Orca-Prism-Windows/OrcaPrism.exe') {
    throw "ZIP missing Orca-Prism-Windows/OrcaPrism.exe"
  }
  if ($EntryNames -notcontains 'Orca-Prism-Windows/runtime/bin/orca-prism.mjs') {
    throw "ZIP missing Orca-Prism-Windows/runtime/bin/orca-prism.mjs"
  }
} finally {
  $VerifyZip.Dispose()
}

# Build Inno Setup installer
$SetupExePath = Join-Path $OutDirAbs "Orca-Prism-Windows-Setup.exe"
$BuiltInstaller = $false
if (-not $SkipInstaller) {
  $IsccExe = $null
  $IsccCmd = Get-Command iscc.exe -ErrorAction SilentlyContinue
  if ($IsccCmd) {
    $IsccExe = $IsccCmd.Source
  } else {
    foreach ($cand in @(
      (Join-Path ${env:ProgramFiles(x86)} "Inno Setup 6\ISCC.exe"),
      (Join-Path $env:ProgramFiles "Inno Setup 6\ISCC.exe")
    )) {
      if ($cand -and (Test-Path $cand)) {
        $IsccExe = $cand
        break
      }
    }
  }
  if (-not $IsccExe) {
    throw "Inno Setup 6 (ISCC.exe) not found. Install Inno Setup 6 or pass -SkipInstaller."
  }
  Write-Host "==> Building Windows Installer via ISCC ($IsccExe)"
  $IssPath = Join-Path $RepoRoot "installer\orca-prism.iss"
  & $IsccExe "/DMyAppVersion=$Version" "/DSourceDir=$StageDir" "/DOutputDir=$OutDirAbs" "/DIconFile=$OrcaPrismIco" $IssPath
  if ($LASTEXITCODE -ne 0) { throw "ISCC.exe failed with exit code $LASTEXITCODE" }
  if (-not (Test-Path $SetupExePath)) {
    throw "Expected installer missing after ISCC: $SetupExePath"
  }
  $BuiltInstaller = $true
}

# Write partial manifest
$ZipSha = (Get-FileHash -LiteralPath $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
$ZipSize = (Get-Item -LiteralPath $ZipPath).Length
$AssetsMap = @{
  windowsZip = @{
    name = "Orca-Prism-Windows.zip"
    sha256 = $ZipSha
    size = $ZipSize
  }
}
if ($BuiltInstaller -and (Test-Path $SetupExePath)) {
  $SetupSha = (Get-FileHash -LiteralPath $SetupExePath -Algorithm SHA256).Hash.ToLowerInvariant()
  $SetupSize = (Get-Item -LiteralPath $SetupExePath).Length
  $AssetsMap["windowsInstaller"] = @{
    name = "Orca-Prism-Windows-Setup.exe"
    sha256 = $SetupSha
    size = $SetupSize
  }
}

$PartialManifest = @{
  schemaVersion = 1
  version = $Version
  tag = "v$Version"
  assets = $AssetsMap
}
$WinManifestPath = Join-Path $OutDirAbs "windows-manifest.json"
$WinManifestJson = ($PartialManifest | ConvertTo-Json -Depth 6) + "`n"
[System.IO.File]::WriteAllText($WinManifestPath, $WinManifestJson, [System.Text.UTF8Encoding]::new($false))
Write-Host "==> Wrote Windows manifest: $WinManifestPath"
