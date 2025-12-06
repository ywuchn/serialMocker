# Setup Tauri icons
# This script helps set up icon files for Tauri development

Write-Host "Setting up Tauri icons..." -ForegroundColor Green

$iconsDir = "src-tauri\icons"

# Ensure icons directory exists
if (-not (Test-Path $iconsDir)) {
    New-Item -ItemType Directory -Path $iconsDir | Out-Null
    Write-Host "Created icons directory" -ForegroundColor Green
}

# Check if icon source exists
$iconSource = $null
if (Test-Path "icon.png") {
    $iconSource = "icon.png"
} elseif (Test-Path "icon.svg") {
    $iconSource = "icon.svg"
}

if ($iconSource) {
    Write-Host "Found icon source: $iconSource" -ForegroundColor Green
    Write-Host "Generating icons with Tauri CLI..." -ForegroundColor Yellow
    
    # Try to use Tauri CLI to generate icons
    yarn tauri icon $iconSource 2>&1 | Out-Null
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Icons generated successfully!" -ForegroundColor Green
        exit 0
    } else {
        Write-Host "Tauri CLI icon generation failed. Trying alternative method..." -ForegroundColor Yellow
    }
}

# Alternative: Download default Tauri icons or create minimal placeholders
Write-Host ""
Write-Host "Creating minimal placeholder icons for development..." -ForegroundColor Yellow
Write-Host "Note: These are minimal placeholders. For production, use proper icons." -ForegroundColor Yellow
Write-Host ""

# Download default Tauri icons from GitHub
$iconUrls = @{
    "32x32.png" = "https://raw.githubusercontent.com/tauri-apps/tauri/dev/tooling/cli/templates/icon/32x32.png"
    "128x128.png" = "https://raw.githubusercontent.com/tauri-apps/tauri/dev/tooling/cli/templates/icon/128x128.png"
    "128x128@2x.png" = "https://raw.githubusercontent.com/tauri-apps/tauri/dev/tooling/cli/templates/icon/128x128@2x.png"
    "icon.icns" = "https://raw.githubusercontent.com/tauri-apps/tauri/dev/tooling/cli/templates/icon/icon.icns"
    "icon.ico" = "https://raw.githubusercontent.com/tauri-apps/tauri/dev/tooling/cli/templates/icon/icon.ico"
}

$downloaded = $false
foreach ($icon in $iconUrls.Keys) {
    $iconPath = Join-Path $iconsDir $icon
    if (-not (Test-Path $iconPath)) {
        Write-Host "Downloading $icon..." -ForegroundColor Cyan
        try {
            Invoke-WebRequest -Uri $iconUrls[$icon] -OutFile $iconPath -ErrorAction Stop
            Write-Host "  ✓ Downloaded $icon" -ForegroundColor Green
            $downloaded = $true
        } catch {
            Write-Host "  ✗ Failed to download $icon" -ForegroundColor Red
            Write-Host "    Error: $_" -ForegroundColor Red
        }
    } else {
        Write-Host "  ✓ $icon already exists" -ForegroundColor Gray
    }
}

if ($downloaded) {
    Write-Host ""
    Write-Host "Icons setup complete!" -ForegroundColor Green
    Write-Host "You can now run: yarn tauri dev" -ForegroundColor Cyan
} else {
    Write-Host ""
    Write-Host "⚠️  Some icons could not be downloaded." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Alternative: Create your own icon" -ForegroundColor Cyan
    Write-Host "  1. Create a 1024x1024 PNG file named 'icon.png' in the project root" -ForegroundColor White
    Write-Host "  2. Run: yarn tauri icon icon.png" -ForegroundColor White
    Write-Host "  3. Or run this script again: .\setup-icons.ps1" -ForegroundColor White
}

