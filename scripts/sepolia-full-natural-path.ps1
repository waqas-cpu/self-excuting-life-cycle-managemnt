# Full natural path: L3 submitEvaluation -> L4 SETTLED -> L5 finalizeSettlement
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$layer4 = Join-Path $root 'layer4'
$layer5 = Join-Path $root 'layer5'
$envFile = Join-Path $layer4 '.env'

if (-not (Test-Path $envFile)) {
    Write-Error "Missing layer4/.env (DEPLOYER_PRIVATE_KEY, SEPOLIA_RPC_URL)"
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Count -eq 2) { Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim() }
}

if (-not $env:SEPOLIA_DISPUTE_WINDOW_SECONDS) {
    $env:SEPOLIA_DISPUTE_WINDOW_SECONDS = '120'
}

$deploy = Get-Content (Join-Path $layer4 'deployments\sepolia.json') -Raw | ConvertFrom-Json
$engine = $deploy.contractEngine
$statePath = Join-Path $layer4 'deployments\sepolia-natural-state.json'

if (-not (Test-Path $statePath)) {
    Write-Host "No natural state file; starting full L3+L4 path..." -ForegroundColor Cyan
} else {
    $contractId = (Get-Content $statePath -Raw | ConvertFrom-Json).contractId
    $fsm = (cast call $engine "fsmState(bytes32)(uint8)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
    Write-Host "On-chain fsmState for natural contract: $fsm (9=SETTLED)" -ForegroundColor Cyan

    $l5Path = Join-Path $layer5 'deployments\sepolia-l5.json'
    $l5Done = $false
    if ((Test-Path $l5Path) -and ((Get-Content $l5Path -Raw) -match 'immutableEventLog')) {
        $l5 = Get-Content $l5Path -Raw | ConvertFrom-Json
        $transitions = (cast call $l5.immutableEventLog "transitionCount(bytes32)(uint256)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
        $l5Done = [int64]$transitions -ge 1
        Write-Host "L5 event log transitions: $transitions" -ForegroundColor Cyan
    }

    if ($fsm -eq '9' -and $l5Done) {
        Write-Host "`nNatural path already complete (L4 SETTLED + L5 finalized)." -ForegroundColor Green
        Write-Host "  contractId: $contractId"
        Write-Host "  L5 state:   $(Join-Path $layer5 'deployments\sepolia-l5-natural-state.json')"
        exit 0
    }

    if ($fsm -eq '9') {
        Write-Host "L4 SETTLED; running L5 finalize only..." -ForegroundColor Yellow
        Set-Location $layer5
        & npm run natural:l5
        exit $LASTEXITCODE
    }
}

# L4 natural path (L3 + wait + L4 prepare + confirm)
if (-not $env:NATURAL_SKIP_DEPLOY) {
    if (Test-Path (Join-Path $layer4 'deployments\sepolia.json')) {
        $env:NATURAL_SKIP_DEPLOY = '1'
        Write-Host "Using existing sepolia.json (NATURAL_SKIP_DEPLOY=1)" -ForegroundColor Yellow
    }
}

Set-Location $layer4
Write-Host "`n=== Phase A: L3 + L4 natural path ===" -ForegroundColor Cyan
& npm run natural:sepolia
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Set-Location $layer5
Write-Host "`n=== Phase B: L5 natural finalize ===" -ForegroundColor Cyan
& npm run natural:l5
exit $LASTEXITCODE
