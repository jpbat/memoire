# Gera um token de longa duração (claude setup-token) e grava-o em secrets\claude-token.txt para o pipeline.
$env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
$runtime = (Get-Content "$PSScriptRoot\config.json" -Raw | ConvertFrom-Json).runtimeDir
if (-not $runtime) { $runtime = $PSScriptRoot }
$file = Join-Path $runtime 'secrets\claude-token.txt'
Write-Host "1) Vai abrir o login do claude.ai no browser. Autoriza (se pedir codigo, cola-o aqui)." -ForegroundColor Cyan
claude setup-token
Write-Host ""
Write-Host "2) Seleciona o token sk-ant-o... acima (Shift + arrastar), copia (Ctrl+C) e cola aqui em baixo (clique direito)." -ForegroundColor Cyan
$t = (Read-Host "Token").Trim()
if ($t -notlike 'sk-ant-*') { Write-Host "Isso nao parece um token (deve comecar por sk-ant-). Nada gravado." -ForegroundColor Red; Read-Host "Enter para fechar"; exit 1 }
Set-Content -Path $file -Value $t -NoNewline -Encoding ascii
Write-Host "Token gravado em $file. Podes fechar esta janela." -ForegroundColor Green
Read-Host "Enter para fechar"
