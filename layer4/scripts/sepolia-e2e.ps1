# End-to-end L4 test on Sepolia: prepare -> wait 12 blocks -> confirm
$ErrorActionPreference = 'Stop'
$layer4 = Split-Path $PSScriptRoot -Parent
$layer3 = Join-Path (Split-Path $layer4 -Parent) 'layer3'
$envFile = Join-Path $layer4 '.env'

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Count -eq 2) { Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim() }
}
Copy-Item $envFile (Join-Path $layer3 '.env') -Force
Set-Location $layer3

Write-Host "=== Phase 1: prepare (setup + submitExecution) ===" -ForegroundColor Cyan
forge script script/SepoliaE2E.s.sol:SepoliaE2E --sig "prepare()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$statePath = Join-Path $layer4 'deployments\sepolia-e2e-state.json'
$state = Get-Content $statePath -Raw | ConvertFrom-Json
$target = [int64]$state.executionBlock + 12
Write-Host "`nWaiting for block $target (executionBlock + 12)..." -ForegroundColor Cyan

do {
    Start-Sleep -Seconds 15
    $current = [int64](cast block-number --rpc-url $env:SEPOLIA_RPC_URL)
    Write-Host "  block $current / $target"
} while ($current -lt $target)

Write-Host "`n=== Phase 2: confirm (confirmSettlement -> SETTLED) ===" -ForegroundColor Cyan
forge script script/SepoliaE2E.s.sol:SepoliaE2E --sig "confirm()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
exit $LASTEXITCODE
