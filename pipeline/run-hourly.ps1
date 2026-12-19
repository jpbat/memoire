# Hourly pipeline: new self-chat messages (saved by the always-on listener) -> metadata -> reel transcripts
# -> carousel images -> Claude analysis -> dashboard -> topic guides -> weekly digest (Sunday >= 19h, sent by the listener).
# WhatsApp itself is read by the "WhatsApp KB listener" task (src/ingest.mjs --daemon), not here.
#   -Quick : started by the listener ~90 s after a new item; skips guides and digest (those stay hourly,
#            so a topic guide is not rewritten with Sonnet on every single share).
# Only one run at a time: a lock file is held while running; a second run exits with code 5.
param([switch]$Quick)
$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force logs | Out-Null
$log = "logs\$(Get-Date -Format yyyy-MM-dd).log"
$env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
# Long-lived token from `claude setup-token` (1 year). The interactive login expires and can't be renewed unattended.
$tokenFile = "$PSScriptRoot\secrets\claude-token.txt"
if (Test-Path $tokenFile) { $env:CLAUDE_CODE_OAUTH_TOKEN = (Get-Content $tokenFile -Raw).Trim() }

try { $lock = [System.IO.File]::Open("$PSScriptRoot\logs\run.lock", 'OpenOrCreate', 'ReadWrite', 'None') }
catch { "`n===== busy $(Get-Date -Format s): another run is going, skipped (Quick=$Quick) =====" | Out-File $log -Append -Encoding utf8; exit 5 }

function Invoke-Step($name, $script) {
  "`n===== $name $(Get-Date -Format s) =====" | Out-File $log -Append -Encoding utf8
  & node $script *>&1 | Out-File $log -Append -Encoding utf8
  "exit code: $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
}

try {
  if ($Quick) { "`n##### quick run (new item) #####" | Out-File $log -Append -Encoding utf8 }
  Invoke-Step 'enrich'     'src\enrich.mjs'
  Invoke-Step 'transcribe' 'src\transcribe.mjs'
  Invoke-Step 'carousel'   'src\carousel.mjs'
  Invoke-Step 'analyze'    'src\analyze.mjs'
  Invoke-Step 'build'      'src\build.mjs'
  if (-not $Quick) {
    Invoke-Step 'guides'     'src\guides.mjs'
    Invoke-Step 'build'      'src\build.mjs'
    Invoke-Step 'digest'     'src\digest.mjs'
  }
} finally { $lock.Close() }
