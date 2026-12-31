#Requires -Version 5.1
<#
.SYNOPSIS
  Claude Code Status Bar - Windows installer / updater.

.DESCRIPTION
  Downloads the status bar into ~\.claude and wires it into settings.json.
  Re-running it is always safe and is also the update mechanism.

  One-liner (PowerShell):
    irm https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main/install.ps1 | iex

.PARAMETER SourceDir
  Install from a local clone instead of downloading (used by CI and offline installs).

.PARAMETER TargetDir
  Install destination. Defaults to $env:CLAUDE_CONFIG_DIR when set, else
  $env:USERPROFILE\.claude (the same dir Claude Code and the script use).
#>
param(
  [string]$SourceDir = '',
  [string]$TargetDir = $(if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' })
)

$ErrorActionPreference = 'Stop'
$RepoRaw = 'https://raw.githubusercontent.com/briansmith80/claude-code-status-bar/main'

function Get-RepoFile {
  param([string]$Name, [string]$Dest)
  if ($SourceDir) {
    Copy-Item -Path (Join-Path $SourceDir $Name) -Destination $Dest -Force
  } else {
    Invoke-WebRequest -UseBasicParsing -Uri "$RepoRaw/$Name" -OutFile $Dest
  }
}

# Write JSON without a BOM: a UTF-8 BOM in settings.json breaks JSON parsers
function Write-NoBomFile {
  param([string]$Path, [string]$Content)
  [System.IO.File]::WriteAllText($Path, $Content, (New-Object System.Text.UTF8Encoding $false))
}

# Read a settings file as the UTF-8 it is. Windows PowerShell 5.1's Get-Content
# assumes the PC's old code page when a file has no BOM, so accented letters
# came back as two wrong ones and were saved that way. A BOM is honoured, and a
# file that is not valid text in its encoding throws instead of being "repaired".
function Read-TextFile {
  param([string]$Path)
  return [System.IO.File]::ReadAllText($Path, (New-Object System.Text.UTF8Encoding $false, $true))
}

New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

# ── Download files ────────────────────────────────────────────
$versionFile = Join-Path $TargetDir '.statusline-version'
$scriptPath = Join-Path $TargetDir 'statusline-command.sh'

# Stage the runtime files, verify each against the release's SHA256SUMS, then
# move them into place - mirroring the runtime self-updater (security finding
# G1). This installer doubles as the documented update path, so it must not
# write a tampered / truncated download. On a checksum mismatch we abort leaving
# the install untouched; when the manifest is unavailable (older fork) the check
# is skipped gracefully. statusline-command.sh is required; the .js helpers are
# optional.
$runtimeFiles = @('statusline-command.sh', 'statusline-helper.js', 'statusline-subagent.js')
$stageDir = New-Item -ItemType Directory -Force -Path `
  (Join-Path ([System.IO.Path]::GetTempPath()) ("ccsb-install-" + [System.IO.Path]::GetRandomFileName()))
try {
  # VERSION is shown now and put in place last: when a later step stops the
  # install, the bar must not call the old script the new version, or --update
  # would answer "already up to date".
  $stagedVersion = Join-Path $stageDir 'VERSION'
  Get-RepoFile -Name 'VERSION' -Dest $stagedVersion
  $version = (Get-Content $stagedVersion -Raw).Trim()
  if (Test-Path $scriptPath) {
    Write-Host "Updating claude-code-status-bar to v$version..."
  } else {
    Write-Host "Installing claude-code-status-bar v$version..."
  }

  foreach ($f in $runtimeFiles) {
    try {
      Get-RepoFile -Name $f -Dest (Join-Path $stageDir $f)
      if (!(Get-Item -LiteralPath (Join-Path $stageDir $f)).Length) { throw "Empty file" }
    } catch {
      $partial = Join-Path $stageDir $f
      if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial -Force }
      if ($f -eq 'statusline-command.sh' -or (Test-Path -LiteralPath (Join-Path $TargetDir $f))) {
        throw "Failed to download $f - aborting (nothing installed). $($_.Exception.Message)"
      }
    }
  }

  $sumsPath = Join-Path $stageDir 'SHA256SUMS'
  $haveSums = $false
  try {
    Get-RepoFile -Name 'SHA256SUMS' -Dest $sumsPath
    $haveSums = (Test-Path $sumsPath) -and ((Get-Item $sumsPath).Length -gt 0)
  } catch { $haveSums = $false }

  $expected = @{}
  if ($haveSums) {
    foreach ($line in Get-Content $sumsPath) {
      $parts = $line.Trim() -split '\s+', 2
      if ($parts.Count -eq 2) {
        $name = Split-Path ($parts[1] -replace '^\*', '') -Leaf   # drop binary marker; basename
        $expected[$name] = $parts[0].ToLower()
      }
    }
    foreach ($f in $runtimeFiles) {
      $staged = Join-Path $stageDir $f
      if (-not (Test-Path $staged)) { continue }   # optional helper not downloaded
      $actual = (Get-FileHash -Path $staged -Algorithm SHA256).Hash.ToLower()
      if (-not $expected.ContainsKey($f) -or $expected[$f] -ne $actual) {
        throw "Checksum verification failed for $f - aborting (nothing installed)."
      }
    }
    Write-Host "  Integrity verified against SHA256SUMS."
  } else {
    Write-Host "  No SHA256SUMS to check against, so the files were not verified."
  }

  # Verified (or skipped gracefully) - move staged files into place.
  Move-Item -Path (Join-Path $stageDir 'statusline-command.sh') -Destination $scriptPath -Force
  foreach ($helper in @('statusline-helper.js', 'statusline-subagent.js')) {
    $staged = Join-Path $stageDir $helper
    if (Test-Path $staged) { Move-Item -Path $staged -Destination (Join-Path $TargetDir $helper) -Force }
  }
  Move-Item -Path $stagedVersion -Destination $versionFile -Force

  # The config template is optional, and checked like the rest: on a first
  # install it becomes statusline.conf, which the bar runs as shell.
  $confExample = Join-Path $TargetDir 'statusline.conf.example'
  $staged = Join-Path $stageDir 'statusline.conf.example'
  $templateInstalled = $false
  try { Get-RepoFile -Name 'statusline.conf.example' -Dest $staged } catch {
    if (Test-Path -LiteralPath $staged) { Remove-Item -LiteralPath $staged -Force }
  }
  if ((Test-Path $staged) -and (Get-Item -LiteralPath $staged).Length) {
    if (-not $haveSums -or $expected['statusline.conf.example'] -eq (Get-FileHash -Path $staged -Algorithm SHA256).Hash.ToLower()) {
      Move-Item -Path $staged -Destination $confExample -Force
      $templateInstalled = $true
    } else {
      Write-Host "  Config template skipped (it does not match SHA256SUMS)."
    }
  }
} finally {
  Remove-Item -Path $stageDir -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host "  Files installed to: $TargetDir"
Write-Host "  Version: $version"

# ── Config template ───────────────────────────────────────────
# Ship a commented reference template (always refreshed) and create the live
# statusline.conf from it on first install ONLY - never overwrite an existing
# one (user config survives updates). Every line is commented, so a fresh copy
# changes nothing; it just makes the options discoverable and editable.
$confFile = Join-Path $TargetDir 'statusline.conf'
if ($templateInstalled -and -not (Test-Path $confFile)) {
  Copy-Item -Path $confExample -Destination $confFile -Force
  Write-Host "  Config created: $confFile (commented - edit to customise)"
} elseif (Test-Path $confFile) {
  Write-Host "  Config kept: $confFile (new options are in statusline.conf.example)"
}

# ── Runtime requirement: Git Bash ─────────────────────────────
if (-not (Get-Command bash -ErrorAction SilentlyContinue)) {
  Write-Warning ("bash was not found on your PATH. The status bar runs via Git for Windows " +
    "(https://git-scm.com/download/win), which Claude Code on Windows requires anyway. " +
    "Install it, then restart your terminal.")
}

# ── Update settings.json ──────────────────────────────────────
# Forward slashes: Claude Code consumes backslashes in command paths.
# The paths are quoted so the commands survive profile dirs with spaces
# (e.g. C:/Users/John Smith) under every spawn shell (bash, PowerShell, cmd).
$fwdTarget = $TargetDir -replace '\\', '/'
$statusCmd = "bash `"$fwdTarget/statusline-command.sh`""
# The subagentStatusLine command older installs wrote; used below only to
# recognise (and retire) that entry now that the agent rows are a mod.
$subagentCmd = "node `"$fwdTarget/statusline-subagent.js`""

# Claude Code draws the agent rows through a mod from 2.1.326 on, and warns
# that subagentStatusLine is deprecated in favour of mods.
$modsCapable = $false
$ccVersion = ''
try {
  $ccVersion = (& claude --version 2>$null | Select-String -Pattern '\d+\.\d+\.\d+').Matches[0].Value
  $modsCapable = ([version]$ccVersion -ge [version]'2.1.326')
} catch { $modsCapable = $false }

$settingsFile = Join-Path $TargetDir 'settings.json'
if (-not (Test-Path $settingsFile)) {
  $settings = [ordered]@{
    statusLine = [ordered]@{ type = 'command'; command = $statusCmd; refreshInterval = 60 }
  }
  Write-NoBomFile -Path $settingsFile -Content (($settings | ConvertTo-Json -Depth 5) + "`n")
  Write-Host "  Created settings: $settingsFile"
} else {
  try {
    # PowerShell 7 turns text that looks like a date into a date and writes it
    # back differently; 7.5 and later can be told to leave it as text.
    $asText = @{}
    if ((Get-Command ConvertFrom-Json).Parameters.ContainsKey('DateKind')) { $asText = @{ DateKind = 'String' } }
    $json = Read-TextFile -Path $settingsFile | ConvertFrom-Json @asText
    $added = @()
    if (-not $json.PSObject.Properties['statusLine']) {
      $json | Add-Member -NotePropertyName 'statusLine' `
        -NotePropertyValue ([pscustomobject]@{ type = 'command'; command = $statusCmd; refreshInterval = 60 })
      $added += 'statusLine'
    }
    # Migrate commands written by older installs: MSYS-style paths (from
    # install.sh under Git Bash, e.g. "node /c/Users/...") fail when Claude
    # Code spawns the command via PowerShell or cmd, and unquoted paths break
    # on profile dirs with spaces. Rewrite only exact matches of our own old
    # commands; customised entries are never touched.
    $migrated = @()
    $msysTarget = $null
    if ($TargetDir -match '^([A-Za-z]):[\\/](.*)$') {
      $msysTarget = '/' + $Matches[1].ToLower() + '/' + ($Matches[2] -replace '\\', '/')
      $oldForms = @("bash $msysTarget/statusline-command.sh", "bash $fwdTarget/statusline-command.sh")
      $entry = $json.PSObject.Properties['statusLine']
      if ($entry -and $oldForms -contains $entry.Value.command) {
        $entry.Value.command = $statusCmd
        $migrated += 'statusLine'
      }
    }
    # Retire subagentStatusLine: the agent panel rows are the
    # status-bar-agent-rows mod now. Remove only an entry this installer wrote
    # (any of its path forms), and only on a Claude Code that draws the rows
    # through a mod; a custom entry is never touched.
    $retired = $false
    $subProp = $json.PSObject.Properties['subagentStatusLine']
    if ($modsCapable -and $subProp -and $subProp.Value) {
      $ownForms = @($subagentCmd, "node $fwdTarget/statusline-subagent.js", 'node ~/.claude/statusline-subagent.js')
      if ($msysTarget) { $ownForms += "node $msysTarget/statusline-subagent.js" }
      if ($ownForms -contains $subProp.Value.command) {
        $json.PSObject.Properties.Remove('subagentStatusLine')
        $retired = $true
      }
    }
    # Older installs (pre-v2.10.1) created a statusLine block with no
    # refreshInterval, so the bar only refreshed on new messages (countdown
    # labels and the live activity line went stale while idle). Add the default
    # to an existing block that lacks one; a value the user set is never touched.
    $refreshAdded = $false
    $slProp = $json.PSObject.Properties['statusLine']
    if ($slProp -and $slProp.Value -and -not $slProp.Value.PSObject.Properties['refreshInterval']) {
      $slProp.Value | Add-Member -NotePropertyName 'refreshInterval' -NotePropertyValue 60
      $refreshAdded = $true
    }
    if ($added.Count -gt 0 -or $migrated.Count -gt 0 -or $refreshAdded -or $retired) {
      # Keep the file as it was: the whole of it is about to be written again.
      # If the copy fails, so does this block, and nothing is changed.
      $backupFile = "$settingsFile.backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
      Copy-Item -LiteralPath $settingsFile -Destination $backupFile
      Write-Host "  Settings backup: $backupFile"
      Write-NoBomFile -Path $settingsFile -Content (($json | ConvertTo-Json -Depth 50) + "`n")
      if ($added.Count -gt 0) { Write-Host "  Updated settings ($($added -join ', ')): $settingsFile" }
      if ($migrated.Count -gt 0) { Write-Host "  Migrated to Windows-native quoted paths ($($migrated -join ', ')): $settingsFile" }
      if ($refreshAdded) { Write-Host "  Added statusLine.refreshInterval (60): $settingsFile" }
      if ($retired) { Write-Host "  Removed the deprecated subagentStatusLine entry: $settingsFile" }
    } else {
      Write-Host "  settings.json already configured - skipped."
    }
  } catch {
    Write-Warning "Could not update settings.json automatically: $($_.Exception.Message)"
    Write-Host '  Add this to settings.json yourself:'
    Write-Host "    `"statusLine`": { `"type`": `"command`", `"command`": `"$statusCmd`", `"refreshInterval`": 60 }"
  }
}

# ── Clear update cache ────────────────────────────────────────
Remove-Item -Path (Join-Path $TargetDir '.statusline-update-cache') -Force -ErrorAction SilentlyContinue

Write-Host ''
Write-Host 'Done! Your status bar should appear automatically.'

# ── The moving bars (an add-on for Claude Code) ──────────────
# Asked once at the end, and only where a person can answer: a console with a
# keyboard, no CI and no Claude Code that runs this. It goes to the folder
# Claude Code itself uses, so with a -TargetDir of your own nothing is asked.
# $env:STATUSLINE_MOVING_BARS = 'yes' or 'no' answers beforehand.
$barsMin = '2.1.358'
$barsSource = 'briansmith80/claude-code-status-bar'
$barsState = 'tell'   # tell | there | added | failed | quiet

$barsCapable = $false
try { $barsCapable = ([version]$ccVersion -ge [version]$barsMin) } catch { $barsCapable = $false }
if ($barsCapable) {
  $confFile = Join-Path $TargetDir 'statusline.conf'
  if (Test-Path (Join-Path $TargetDir 'plugins/store/usage-bars_*.json')) {
    $barsState = 'there'
  } elseif ((Test-Path $confFile) -and "$env:STATUSLINE_MOVING_BARS" -notmatch '^[yY]') {
    # show_mod_hint=false: they asked not to hear of it. The last one counts,
    # as the file is sourced.
    $hintLine = Select-String -Path $confFile -Pattern '^\s*show_mod_hint=(.*)$' | Select-Object -Last 1
    if ($hintLine -and $hintLine.Matches[0].Groups[1].Value -match '^["'']?false') { $barsState = 'quiet' }
  }
  $ccDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' }
  $isUsual = $TargetDir.TrimEnd('\', '/') -eq $ccDir.TrimEnd('\', '/')
  $barsAnswer = "$env:STATUSLINE_MOVING_BARS"
  if ($barsState -eq 'tell' -and $isUsual -and -not $barsAnswer -and -not $env:CI -and -not $env:CLAUDECODE `
      -and [Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
    Write-Host ''
    Write-Host '  There is more: the moving bars. Your context and limits as bars that fill'
    Write-Host '  while Claude works, above the message box. Click one for a side panel with'
    Write-Host '  your usage, your agents and all settings.'
    Write-Host '  It is an add-on from this same project: code of its own that runs inside'
    Write-Host '  Claude Code. It sends nothing anywhere, and /bars off hides it.'
    # Where nobody can answer after all, Read-Host throws: that counts as no.
    try {
      $barsAnswer = Read-Host '  Add the moving bars too? [Y/n]'
      if (-not $barsAnswer) { $barsAnswer = 'yes' }
    } catch { $barsAnswer = 'no' }
  }
  if ($barsState -eq 'tell' -and $isUsual -and $barsAnswer -match '^[yY]') {
    Write-Host ''
    Write-Host '  Adding the moving bars...'
    $barsState = 'failed'
    try {
      & claude plugin install usage-bars --marketplace $barsSource
      if ($LASTEXITCODE -ne 0) {
        # A marketplace that was added earlier can be an older list without
        # the add-on: fetch the new one and try once more.
        & claude plugin marketplace update claude-code-status-bar
        & claude plugin install usage-bars --marketplace $barsSource
      }
      if ($LASTEXITCODE -eq 0) { $barsState = 'added' }
    } catch { $barsState = 'failed' }
  }
}

Write-Host ''
if ($barsState -eq 'added') {
  Write-Host '  The moving bars are in. Start Claude Code again, then type:'
  Write-Host '    /bars demo       see them move'
  Write-Host '    /bars settings   pick what you see'
  Write-Host '    /bars off        hide them'
  Write-Host ''
} elseif ($barsState -eq 'tell' -or $barsState -eq 'failed') {
  if ($barsState -eq 'failed') {
    Write-Host '  The moving bars could not be added from here. The status bar works without them.'
    Write-Host '  To try again, run in Claude Code:'
  } else {
    Write-Host '  The moving bars: your context and limits as bars that fill while Claude works,'
    Write-Host "  above the message box, with a side panel. For Claude Code $barsMin or later."
    Write-Host '  To add them, run in Claude Code:'
  }
  Write-Host '    /plugin install usage-bars --marketplace briansmith80/claude-code-status-bar'
  Write-Host '  If Claude Code does not find the add-on, type this and try again:'
  Write-Host '    /plugin marketplace update claude-code-status-bar'
  Write-Host '  Then type /bars demo. If it shows nothing, start Claude Code again.'
  Write-Host ''
  Write-Host "  Only want the rows of the agent list in the status bar's look (2.1.326 or later)?"
  Write-Host '    /plugin marketplace add briansmith80/claude-code-status-bar'
  Write-Host '    /plugin install status-bar-agent-rows@claude-code-status-bar'
  Write-Host ''
}
Write-Host '  If it helps you, a star on GitHub helps other people find it:'
Write-Host '    https://github.com/briansmith80/claude-code-status-bar'
