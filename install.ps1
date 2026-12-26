$ErrorActionPreference = 'Stop'

$DefaultRepo = 'https://github.com/WindriseAI/windrise-agy-suite.git'
$RepoUrl = if ($env:WINDRISE_AGY_REPO) { $env:WINDRISE_AGY_REPO } elseif ($env:AGY_BOOST_REPO) { $env:AGY_BOOST_REPO } else { $DefaultRepo }
$MirrorRaw = if ($env:WINDRISE_AGY_MIRROR) { $env:WINDRISE_AGY_MIRROR.Trim() } elseif ($env:AGY_BOOST_MIRROR) { $env:AGY_BOOST_MIRROR.Trim() } else { '' }

function Normalize-MirrorPrefix([string]$Raw) {
  if ([string]::IsNullOrWhiteSpace($Raw)) {
    return ''
  }
  if ($Raw -notmatch '^https?://') {
    throw "WINDRISE_AGY_MIRROR must start with http:// or https:// (got: $Raw)"
  }
  return ($Raw.TrimEnd('/') + '/')
}

function Rewrite-GitHubUrl([string]$Url, [string]$Prefix) {
  if ([string]::IsNullOrWhiteSpace($Prefix)) {
    return $Url
  }
  if ($Url.StartsWith($Prefix)) {
    return $Url
  }
  if ($Url -match '^https?://github\.com/') {
    return "$Prefix$Url"
  }
  return $Url
}

function Find-NodeGe20 {
  $candidates = @()
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) {
    $candidates += $cmd.Source
  }
  if ($env:ProgramFiles) {
    $candidates += (Join-Path $env:ProgramFiles 'nodejs\node.exe')
  }
  if ($env:LOCALAPPDATA) {
    $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\nodejs\node.exe')
  }

  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path $candidate)) {
      & $candidate -e "const v = parseInt((process.versions.node || '0').split('.')[0], 10); process.exit(v >= 20 ? 0 : 1);" *> $null
      if ($LASTEXITCODE -eq 0) {
        return $candidate
      }
    }
  }
  return $null
}

$NodeBin = Find-NodeGe20
if (-not $NodeBin) {
  Write-Error @"
Node.js >= 20.0.0 is required for Windrise AGY Suite.
Install Node.js LTS:
  winget install OpenJS.NodeJS.LTS
Or download from: https://nodejs.org/
"@
  exit 1
}

$LocalRepo = $null
if ((Test-Path (Join-Path $PWD 'bin\windrise-agy.mjs')) -and (Test-Path (Join-Path $PWD 'package.json'))) {
  $LocalRepo = $PWD.Path
} elseif ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot 'bin\windrise-agy.mjs')) -and (Test-Path (Join-Path $PSScriptRoot 'package.json'))) {
  $LocalRepo = $PSScriptRoot
}

$MirrorPrefix = Normalize-MirrorPrefix $MirrorRaw

if ($LocalRepo -and -not $env:WINDRISE_AGY_REPO -and -not $env:AGY_BOOST_REPO) {
  $TargetRepo = $LocalRepo
} else {
  $gitCmd = Get-Command git -ErrorAction SilentlyContinue
  if (-not $gitCmd) {
    Write-Error @"
git is required to clone Windrise AGY Suite.
Install git:
  winget install Git.Git
"@
    exit 1
  }

  $CloneUrl = Rewrite-GitHubUrl $RepoUrl $MirrorPrefix
  $UserHome = if ($env:USERPROFILE) { $env:USERPROFILE } else { $HOME }
  $TargetRepo = Join-Path $UserHome '.gemini\windrise-agy\repo'
  $ParentDir = Split-Path -Parent $TargetRepo
  if (-not (Test-Path $ParentDir)) {
    New-Item -ItemType Directory -Path $ParentDir -Force | Out-Null
  }

  if (Test-Path (Join-Path $TargetRepo '.git')) {
    Write-Host "Updating Windrise AGY Suite in $TargetRepo..."
    & git -C $TargetRepo pull --ff-only -- $CloneUrl
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  } else {
    Write-Host "Cloning Windrise AGY Suite from $CloneUrl into $TargetRepo..."
    & git clone --depth 1 -- $CloneUrl $TargetRepo
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
}

$ForwardArgs = @($args)
$HasMirrorFlag = $false
foreach ($a in $ForwardArgs) {
  if ($a -eq '--mirror' -or $a -like '--mirror=*') {
    $HasMirrorFlag = $true
    break
  }
}

$SubCmd = if ($ForwardArgs.Count -gt 0) { $ForwardArgs[0] } else { '' }
if ($MirrorPrefix -and -not $HasMirrorFlag -and ($SubCmd -eq 'install' -or $SubCmd -eq 'update')) {
  $ForwardArgs += @('--mirror', $MirrorPrefix)
}

& $NodeBin (Join-Path $TargetRepo 'bin\windrise-agy.mjs') @ForwardArgs
exit $LASTEXITCODE
