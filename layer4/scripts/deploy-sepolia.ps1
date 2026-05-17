# Load layer4/.env and broadcast DeploySepolia from layer3 (Foundry).
$ErrorActionPreference = 'Stop'
$layer4 = Split-Path $PSScriptRoot -Parent
$layer3 = Join-Path (Split-Path $layer4 -Parent) 'layer3'
$envFile = Join-Path $layer4 '.env'

if (-not (Test-Path $envFile)) {
    Write-Error "Missing $envFile � copy .env.example and set DEPLOYER_PRIVATE_KEY + SEPOLIA_RPC_URL"
}

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -match '^\s*$') { return }
    $parts = $_ -split '=', 2
    if ($parts.Count -eq 2) { Set-Item -Path "env:$($parts[0].Trim())" -Value $parts[1].Trim() }
}

Copy-Item $envFile (Join-Path $layer3 '.env') -Force
Set-Location $layer3

Write-Host "Deployer:" (cast wallet address --private-key $env:DEPLOYER_PRIVATE_KEY)
Write-Host "Balance:" (cast balance (cast wallet address --private-key $env:DEPLOYER_PRIVATE_KEY) --rpc-url $env:SEPOLIA_RPC_URL) "wei"
Write-Host ""

forge script script/DeploySepolia.s.sol:DeploySepolia `
    --rpc-url $env:SEPOLIA_RPC_URL `
    --broadcast `
    --slow `
    -vvv
