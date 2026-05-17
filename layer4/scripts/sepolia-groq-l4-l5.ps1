# L4 prepare -> 12 blocks -> L4 confirm SETTLED -> L5 finalize for sepolia-l2-groq-v1
$ErrorActionPreference = 'Stop'
$layer4 = Split-Path $PSScriptRoot -Parent
$layer3 = Join-Path (Split-Path $layer4 -Parent) 'layer3'
$layer5 = Join-Path (Split-Path $layer4 -Parent) 'layer5'
$envFile = Join-Path $layer4 '.env'

if (-not (Test-Path $envFile)) {
    Write-Error "Missing layer4/.env"
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Count -eq 2) { Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim() }
}

$env:SEPOLIA_GROQ_STATE_FILE = 'sepolia-l2-groq-state.json'
$statePath = Join-Path $layer4 "deployments\$($env:SEPOLIA_GROQ_STATE_FILE)"
$l5Deploy = Get-Content (Join-Path $layer5 'deployments\sepolia-l5.json') -Raw | ConvertFrom-Json

if (-not (Test-Path $statePath)) {
    Write-Error "Run layer2 npm run l2-l3:sepolia first (missing $statePath)"
}

Copy-Item $envFile (Join-Path $layer3 '.env') -Force
Copy-Item $envFile (Join-Path $layer5 '.env') -Force

$deploy = Get-Content (Join-Path $layer4 'deployments\sepolia.json') -Raw | ConvertFrom-Json
$engine = $deploy.contractEngine
$l4Engine = $deploy.executionEngine
$state = Get-Content $statePath -Raw | ConvertFrom-Json
$contractId = $state.contractId

$fsm = (cast call $engine "fsmState(bytes32)(uint8)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
$execStatus = (cast call $l4Engine "executionStatus(bytes32)(uint8)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
Write-Host "fsmState: $fsm (4=TRIGGERED, 7=EXECUTING, 8=SETTLEMENT_PENDING, 9=SETTLED)" -ForegroundColor Cyan
Write-Host "L4 executionStatus: $execStatus (1=SETTLEMENT_PENDING)" -ForegroundColor Cyan

function Invoke-L5Finalize {
    $eventLog = $l5Deploy.immutableEventLog
    $transitions = (cast call $eventLog "transitionCount(bytes32)(uint256)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim().Split(' ')[0]
    if ([int64]$transitions -gt 0) {
        Write-Host "L5 already has $transitions transition(s) for groq-v1 - done." -ForegroundColor Green
        return 0
    }
    Set-Location $layer5
    Write-Host "`n=== L5 finalizeSettlement (groq-v1) ===" -ForegroundColor Cyan
    forge script script/SepoliaL5FinalizeGroq.s.sol:SepoliaL5FinalizeGroq --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
    return $LASTEXITCODE
}

function Wait-ConfirmBlocks {
    param([object]$StateJson)
    if (-not $StateJson.PSObject.Properties['executionBlock']) {
        Write-Error "State file missing executionBlock - run L4 prepare sync first"
    }
    $target = [int64]$StateJson.executionBlock + 12
    Write-Host "`nWaiting for block $target (executionBlock + 12)..." -ForegroundColor Cyan
    do {
        Start-Sleep -Seconds 15
        $current = [int64](cast block-number --rpc-url $env:SEPOLIA_RPC_URL)
        Write-Host "  block $current / $target"
    } while ($current -lt $target)
}

function Invoke-L4ConfirmAndL5 {
    Set-Location $layer3
    Write-Host "`n=== L4 confirm -> SETTLED ===" -ForegroundColor Cyan
    forge script script/SepoliaGroqL4Path.s.sol:SepoliaGroqL4Path --sig "l4Confirm()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    exit (Invoke-L5Finalize)
}

if ($fsm -eq '9') {
    Write-Host "L4 SETTLED; L5 finalize only..." -ForegroundColor Yellow
    exit (Invoke-L5Finalize)
}

if ($fsm -in @('7', '8') -or $execStatus -eq '1') {
    Write-Host "L4 submit already in flight - sync handoff, confirm, L5..." -ForegroundColor Yellow
    if ($execStatus -eq '1') {
        Set-Location $layer3
        forge script script/SepoliaGroqL4Path.s.sol:SepoliaGroqL4Path --sig "l4Prepare()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
        $state = Get-Content $statePath -Raw | ConvertFrom-Json
    }
    Wait-ConfirmBlocks -StateJson $state
    Invoke-L4ConfirmAndL5
}

if ($fsm -ne '4') {
    Write-Error "Contract must be TRIGGERED (4) before L4 prepare. Current fsm=$fsm execStatus=$execStatus. Run: cd layer2; npm run l2-l3:sepolia"
}

Write-Host "`nWaiting for dispute window to elapse..." -ForegroundColor Cyan
do {
    Start-Sleep -Seconds 10
    $ts = [int64](cast block latest --field timestamp --rpc-url $env:SEPOLIA_RPC_URL)
    $ddlOut = (cast call $engine "disputeDeadline(bytes32)(uint256)" $contractId --rpc-url $env:SEPOLIA_RPC_URL).Trim()
    $ddl = [int64]($ddlOut.Split(' ')[0])
    Write-Host "  timestamp $ts / deadline $ddl"
} while ($ts -le $ddl)

Set-Location $layer3
Write-Host "`n=== L4 prepare (groq-v1) ===" -ForegroundColor Cyan
forge script script/SepoliaGroqL4Path.s.sol:SepoliaGroqL4Path --sig "l4Prepare()" --rpc-url $env:SEPOLIA_RPC_URL --broadcast --slow -vvv
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$state = Get-Content $statePath -Raw | ConvertFrom-Json
Wait-ConfirmBlocks -StateJson $state
Invoke-L4ConfirmAndL5
