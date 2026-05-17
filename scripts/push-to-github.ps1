# Push clean codebase to GitHub (no secrets, tests included)
# Usage: powershell -ExecutionPolicy Bypass -File scripts/push-to-github.ps1
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

$remote = 'https://github.com/waqas-cpu/self-excuting-life-cycle-managemnt.git'

Write-Host "Repo root: $root" -ForegroundColor Cyan

if (-not (Test-Path '.git')) {
    git init
    Write-Host 'Initialized git repository.' -ForegroundColor Green
}

git add -A

$bad = git diff --cached --name-only | Where-Object {
    $_ -match '\.env$' -and $_ -notmatch '\.env\.example$'
}
if ($bad) {
    Write-Error "Refusing to commit secret files: $($bad -join ', ')"
}

$badCache = git diff --cached --name-only | Where-Object { $_ -match '[\\/]cache[\\/]' -or $_ -match 'node_modules' }
if ($badCache) {
    Write-Host 'Unstaging cache/node_modules (should be gitignored):' -ForegroundColor Yellow
    $badCache | ForEach-Object { git reset -q HEAD -- $_ }
}

$staged = (git diff --cached --name-only | Measure-Object -Line).Lines
Write-Host "Staged files: $staged" -ForegroundColor Cyan

if ($staged -eq 0) {
    Write-Error 'Nothing to commit. Check .gitignore.'
}

git commit -m @"
Add self-executing smart contract lifecycle manager (L2-L5 + dashboard).

Sepolia Groq pipeline, Forge/Vitest tests, React dashboard with lifecycle runner.
Secrets and build artifacts are gitignored; use .env.example files locally.
"@

git branch -M main
if (-not (git branch --list develop)) {
    git branch develop
}

$hasRemote = git remote | Select-String -Pattern '^origin$'
if (-not $hasRemote) {
    git remote add origin $remote
} else {
    git remote set-url origin $remote
}

Write-Host 'Pushing main...' -ForegroundColor Cyan
git push -u origin main --force

Write-Host 'Pushing develop...' -ForegroundColor Cyan
git push -u origin develop --force

Write-Host "`nDone. Remote: $remote" -ForegroundColor Green
Write-Host 'Branches: main, develop' -ForegroundColor Green
Write-Host "`nIMPORTANT: Rotate GROQ_API_KEY, Alchemy RPC key, and deployer wallet if they were ever shared." -ForegroundColor Yellow
