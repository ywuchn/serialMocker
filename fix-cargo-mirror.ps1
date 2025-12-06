# Fix Cargo mirror configuration script
# Switch from USTC mirror to Tsinghua mirror or official source

Write-Host "Fixing Cargo mirror configuration..." -ForegroundColor Green

$cargoConfigPath = "$env:USERPROFILE\.cargo\config"
$cargoConfigTomlPath = "$env:USERPROFILE\.cargo\config.toml"

# Check and backup existing config
if (Test-Path $cargoConfigPath) {
    $backupPath = "$cargoConfigPath.backup.$(Get-Date -Format 'yyyyMMddHHmmss')"
    Copy-Item $cargoConfigPath $backupPath
    Write-Host "Backed up original config to: $backupPath" -ForegroundColor Yellow
}

if (Test-Path $cargoConfigTomlPath) {
    $backupPath = "$cargoConfigTomlPath.backup.$(Get-Date -Format 'yyyyMMddHHmmss')"
    Copy-Item $cargoConfigTomlPath $backupPath
    Write-Host "Backed up original config.toml to: $backupPath" -ForegroundColor Yellow
}

# Create new config file (using Tsinghua mirror) - use TOML format
$newConfig = @"
[source.crates-io]
registry = "https://github.com/rust-lang/crates.io-index"

# Switch to Tsinghua mirror (more stable)
replace-with = 'tuna'

# Tsinghua University mirror
[source.tuna]
registry = "https://mirrors.tuna.tsinghua.edu.cn/git/crates.io-index.git"

# USTC mirror (backup)
[source.ustc]
registry = "https://mirrors.ustc.edu.cn/crates.io-index"

# Shanghai Jiao Tong University mirror (backup)
[source.sjtu]
registry = "https://mirrors.sjtug.sjtu.edu.cn/git/crates.io-index"

# rustcc community (backup)
[source.rustcc]
registry = "https://crates.rustcc.cn/crates.io-index"
"@

# Write new config in TOML format (preferred)
$newConfig | Out-File -FilePath $cargoConfigTomlPath -Encoding utf8 -NoNewline
Write-Host "Updated Cargo config.toml to use Tsinghua mirror" -ForegroundColor Green
Write-Host ""
Write-Host "If Tsinghua mirror also has issues, switch to official source:" -ForegroundColor Yellow
Write-Host "  Change 'replace-with = tuna' to 'replace-with = crates-io'" -ForegroundColor White
Write-Host ""
Write-Host "You can now try running: yarn tauri dev" -ForegroundColor Cyan
