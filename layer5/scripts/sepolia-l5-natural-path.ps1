# L5 deploy (if needed) + finalizeSettlement for sepolia-natural-v1 after L4 SETTLED
$ErrorActionPreference = 'Stop'
$layer5 = Split-Path $PSScriptRoot -Parent
$layer4 = Join-Path (Split-Path $layer5 -Parent) 'layer4'
$envFile = Join-Path $layer4 '.env'

if (-not (Test-Path $envFile)) {
    Write-Error "Missing layer4/.env (DEPLOYER_PRIVATE_KEY, SEPOLIA_RPC_URL)"
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Count -eq 2) { Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim() }
}

Copy-Item $envFile (Join-Path $layer5 '.env') -Force
Set-Location $layer5

$l5Deploy = Join-Path $layer5 'deployments\sepolia-l5.json'
$forceRedeploy = ($env:L5_FORCE_REDEPLOY -eq '1')
$l5Ready = (Test-Path $l5Deploy) -and ((Get-Content $l5Deploy -Raw) -match 'settlementHub')
if ($forceRedeploy -and $l5Ready) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $backup = Join-Path $layer5 "deployments\sepolia-l5.backup-$stamp.json"
    Copy-Item $l5Deploy $backup -Force
    Write-Host "`n=== L5_FORCE_REDEPLOY=1 (backup: $backup) ===" -ForegroundColor Yellow
    $l5Ready = $false
}
if (-not $l5Ready) {
    Write-Host "`n=== Deploy L5 stack to Sepolia ===" -ForegroundColor Cyan
    if (-not $env:ALLOW_MOCK_ZK_VERIFIER) { $env:ALLOW_MOCK_ZK_VERIFIER = '1' }
    forge script script/DeploySepoliaL5.s.sol:DeploySepoliaL5 --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "`n=== Using existing sepolia-l5.json (set L5_FORCE_REDEPLOY=1 to redeploy) ===" -ForegroundColor Yellow
}

$statePath = Join-Path $layer4 'deployments\sepolia-natural-state.json'
if (-not (Test-Path $statePath)) {
    Write-Error "Run layer4 natural path first (npm run natural:sepolia)"
}

$deploy = Get-Content (Join-Path $layer4 'deployments\sepolia.json') -Raw | ConvertFrom-Json
$engine = $deploy.contractEngine
$contractId = (Get-Content $statePath -Raw | ConvertFrom-Json).contractId

$fsm = (cast call $engine "fsmState(bytes32)(uint8)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
Write-Host "L4 fsmState (9=SETTLED): $fsm" -ForegroundColor Cyan
if ($fsm -ne '9') {
    Write-Error "Contract must be SETTLED on L4 before L5 finalize. Run: cd layer4; npm run natural:sepolia"
}

$l5Json = Get-Content $l5Deploy -Raw | ConvertFrom-Json
if ($l5Json.immutableEventLog) {
    $transitions = (cast call $l5Json.immutableEventLog "transitionCount(bytes32)(uint256)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
    if ([int64]$transitions -ge 1 -and -not $forceRedeploy) {
        Write-Host "L5 already finalized for this contract (transitions=$transitions). Skipping." -ForegroundColor Green
        exit 0
    }
}

Write-Host "`n=== L5 grant roles (hub wiring) ===" -ForegroundColor Cyan
forge script script/GrantSepoliaL5Roles.s.sol:GrantSepoliaL5Roles --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== L5 finalizeSettlement (integration 4.1) ===" -ForegroundColor Cyan
forge script script/SepoliaL5Finalize.s.sol:SepoliaL5Finalize --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
exit $LASTEXITCODE
