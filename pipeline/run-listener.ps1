# Always-on WhatsApp listener (started at logon). Restarts itself if node exits unexpectedly.
Set-Location $PSScriptRoot
$env:Path = "$env:USERPROFILE\.local\bin;$env:Path"  # claude, for answering "?" questions
$runtime = (Get-Content "$PSScriptRoot\config.json" -Raw | ConvertFrom-Json).runtimeDir
if (-not $runtime) { $runtime = $PSScriptRoot }
New-Item -ItemType Directory -Force "$runtime\logs" | Out-Null
while ($true) {
  $log = "$runtime\logs\listener-$(Get-Date -Format yyyy-MM).log"
  & node src\ingest.mjs --daemon *>&1 | Out-File $log -Append -Encoding utf8
  if ($LASTEXITCODE -eq 2 -or $LASTEXITCODE -eq 3) { "Not linked / logged out (exit $LASTEXITCODE). Stopping." | Out-File $log -Append -Encoding utf8; break }
  Start-Sleep -Seconds 30
}
