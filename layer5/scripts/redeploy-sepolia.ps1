$env:L5_FORCE_REDEPLOY = '1'
& (Join-Path $PSScriptRoot 'sepolia-l5-natural-path.ps1')
