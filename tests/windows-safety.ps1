# Parse entry points as data. Only invoke the two read-only validation functions.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
function Read-PrismAst([string]$file) {
  $errors = $tokens = $null
  $ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path $root $file), [ref]$tokens, [ref]$errors)
  if ($errors.Count) { throw "$file syntax errors: $errors" }
  return $ast
}

foreach ($file in 'scripts/install-win.ps1', 'scripts/build-win.ps1', 'scripts/uninstall-win.ps1') {
  $ast = Read-PrismAst $file
  $bad = $ast.FindAll({
    param($node)
    $node -is [Management.Automation.Language.CommandAst] -and $node.GetCommandName() -eq 'Test-Path' -and
      $node.CommandElements.Extent.Text -contains '-and'
  }, $true)
  if ($bad.Count) { throw "S1 Test-Path received -and in $file" }
  if ($file -eq 'scripts/install-win.ps1') {
    $logical = $ast.Find({
      param($node)
      $node -is [Management.Automation.Language.BinaryExpressionAst] -and $node.Operator -eq 'And' -and
        $node.Left.Extent.Text -like '*Test-Path*OrcaPrism.exe*' -and $node.Right.Extent.Text -like '*Test-Path*orca-prism.mjs*'
    }, $true)
    if (!$logical) { throw 'S1 expected a logical AND between package markers' }
  }
}
Write-Output 'S1 verified package detection and parsed install, build and uninstall scripts'

$uninstall = Read-PrismAst 'scripts/uninstall-win.ps1'
foreach ($name in 'Assert-PrismDirectory', 'Test-PrismWatch') {
  $fn = $uninstall.Find({
    param($node)
    $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name
  }, $true)
  if (!$fn -or $fn.Extent.Text -match 'Remove-Item|Stop-Process|\.Kill\(') { throw "Unsafe validator: $name" }
  . ([scriptblock]::Create($fn.Extent.Text))
}

function Assert-PrismRefusal([string]$path) {
  try { Assert-PrismDirectory $path } catch { return }
  throw "S2 expected refusal for $path"
}

$fixture = Join-Path ([IO.Path]::GetTempPath()) ("prism-check-" + [guid]::NewGuid().ToString('N'))
try {
  $runtime = Join-Path $fixture 'Prism test'
  $bin = Join-Path $runtime 'bin'
  $null = [IO.Directory]::CreateDirectory($bin)
  Assert-PrismRefusal $HOME
  Assert-PrismRefusal ([IO.Path]::GetPathRoot($runtime))
  Assert-PrismRefusal $runtime
  $cli = Join-Path $bin 'orca-prism.mjs'
  [IO.File]::WriteAllText($cli, '')
  [IO.File]::WriteAllText((Join-Path $runtime 'package.json'), '{"name":"orca-prism-suite"}')
  Assert-PrismDirectory $runtime
  $sentinel = Join-Path $runtime 'personal.txt'
  [IO.File]::WriteAllText($sentinel, 'untouched')
  Assert-PrismRefusal $runtime
  if ([IO.File]::ReadAllText($sentinel) -ne 'untouched') { throw 'S2 sentinel changed' }
  Write-Output 'S2 verified root, home, missing markers, managed runtime and mixed directory'

  $updater = Get-Content -LiteralPath (Join-Path $root 'src/updater.mjs') -Raw -Encoding UTF8
  if (!$updater.Replace("`r", '').Contains($fn.Extent.Text.Replace("`r", ''))) { throw 'S20 watch predicates differ' }
  $processInfo = @{ Name = 'node.exe'; CommandLine = '"C:\Program Files\node.exe" "' + $cli + '" watch --config "C:\a b.json"' }
  if (!(Test-PrismWatch $processInfo $cli)) { throw 'S20 valid quoted CLI rejected' }
  foreach ($cmd in @('node.exe "other\orca-prism.mjs" watch', ('node.exe "' + $cli + '" watcher'),
      ('node.exe other.mjs "' + $cli + '" watch'), ('node.exe ' + $cli + ' watch'))) {
    $processInfo.CommandLine = $cmd
    if (Test-PrismWatch $processInfo $cli) { throw "S20 unsafe match: $cmd" }
  }
  $processInfo.Name = 'editor.exe'
  $processInfo.CommandLine = 'editor.exe "' + $cli + '" watch'
  if (Test-PrismWatch $processInfo $cli) { throw 'S20 unrelated process accepted' }
  Write-Output 'S20 verified quoted paths, distinct watch token and process identity without accessing processes'
} finally {
  if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture -Recurse -Force }
}
