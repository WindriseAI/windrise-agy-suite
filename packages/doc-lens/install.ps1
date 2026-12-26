$ErrorActionPreference = 'Stop'

$RepoUrl = if ($env:WINDRISE_AGY_SUITE_REPO) { $env:WINDRISE_AGY_SUITE_REPO } else { 'https://github.com/WindriseAI/windrise-agy-suite.git' }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error 'Node.js >= 20.0.0 is required.'
  exit 1
}

if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot 'plugin.json')) -and (Test-Path (Join-Path $PSScriptRoot 'scripts\install.mjs'))) {
  & node (Join-Path $PSScriptRoot 'scripts\install.mjs') @args
  exit $LASTEXITCODE
}

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("windrise-doc-lens-" + [System.Guid]::NewGuid().ToString('N'))
try {
  & git clone --depth 1 -- $RepoUrl $TmpDir
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  & node (Join-Path $TmpDir 'packages\doc-lens\scripts\install.mjs') @args
  exit $LASTEXITCODE
} finally {
  if (Test-Path $TmpDir) { Remove-Item -Recurse -Force $TmpDir }
}
