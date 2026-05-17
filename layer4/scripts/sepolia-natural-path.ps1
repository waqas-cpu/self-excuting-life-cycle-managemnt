# Natural L3 (submitEvaluation) -> wait dispute window -> L4 prepare -> 12 blocks -> confirm SETTLED
$ErrorActionPreference = 'Stop'
$layer4 = Split-Path $PSScriptRoot -Parent
$layer3 = Join-Path (Split-Path $layer4 -Parent) 'layer3'
$envFile = Join-Path $layer4 '.env'

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Count -eq 2) { Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim() }
}
if (-not $env:SEPOLIA_DISPUTE_WINDOW_SECONDS) {
    $env:SEPOLIA_DISPUTE_WINDOW_SECONDS = '120'
}
Copy-Item $envFile (Join-Path $layer3 '.env') -Force
Set-Location $layer3

if ($env:NATURAL_SKIP_L3 -ne '1') {
    Write-Host "`n=== Phase 1: L3 natural submitEvaluation -> TRIGGERED ===" -ForegroundColor Cyan
    forge script script/SepoliaNaturalPath.s.sol:SepoliaNaturalPath --sig "l3()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "`n=== Skipping L3 (NATURAL_SKIP_L3=1) ===" -ForegroundColor Yellow
}

if ($env:NATURAL_SKIP_DEPLOY -ne '1') {
    Write-Host "=== Redeploy L3+L4 (SEPOLIA_DISPUTE_WINDOW_SECONDS=$($env:SEPOLIA_DISPUTE_WINDOW_SECONDS)) ===" -ForegroundColor Cyan
    forge script script/DeploySepolia.s.sol:DeploySepolia --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$deploy = Get-Content (Join-Path $layer4 'deployments\sepolia.json') -Raw | ConvertFrom-Json
$engine = $deploy.contractEngine
$statePath = Join-Path $layer4 'deployments\sepolia-natural-state.json'
$state = Get-Content $statePath -Raw | ConvertFrom-Json
$contractId = $state.contractId
Write-Host "`nWaiting for on-chain dispute window to elapse..." -ForegroundColor Cyan
do {
    Start-Sleep -Seconds 10
    $ts = [int64](cast block latest --field timestamp --rpc-url $env:SEPOLIA_RPC_URL)
    $ddlOut = (cast call $engine "disputeDeadline(bytes32)(uint256)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim()
    $ddl = [int64]($ddlOut.Split(' ')[0])
    Write-Host "  timestamp $ts / on-chain deadline $ddl"
} while ($ts -le $ddl)

Write-Host "`n=== Phase 2: L4 prepare (submitExecution + recordSubmission) ===" -ForegroundColor Cyan
forge script script/SepoliaNaturalPath.s.sol:SepoliaNaturalPath --sig "l4Prepare()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$state = Get-Content $statePath -Raw | ConvertFrom-Json
$target = [int64]$state.executionBlock + 12
Write-Host "`nWaiting for block $target (executionBlock + 12)..." -ForegroundColor Cyan
do {
    Start-Sleep -Seconds 15
    $current = [int64](cast block-number --rpc-url $env:SEPOLIA_RPC_URL)
    Write-Host "  block $current / $target"
} while ($current -lt $target)

Write-Host "`n=== Phase 3: L4 confirm (confirmSettlement -> SETTLED) ===" -ForegroundColor Cyan
forge script script/SepoliaNaturalPath.s.sol:SepoliaNaturalPath --sig "l4Confirm()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
exit $LASTEXITCODE
