# Create minimal placeholder icons for Tauri development
# These are minimal valid icon files that will allow the build to proceed

Write-Host "Creating minimal placeholder icons..." -ForegroundColor Green

$iconsDir = "src-tauri\icons"

# Ensure icons directory exists
if (-not (Test-Path $iconsDir)) {
    New-Item -ItemType Directory -Path $iconsDir | Out-Null
}

# Create a minimal 1x1 pixel PNG (base64 encoded)
$png32Base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
$png128Base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

# Create minimal PNG files
$png32Bytes = [Convert]::FromBase64String($png32Base64)
[System.IO.File]::WriteAllBytes((Join-Path $iconsDir "32x32.png"), $png32Bytes)
Write-Host "Created 32x32.png" -ForegroundColor Green

$png128Bytes = [Convert]::FromBase64String($png128Base64)
[System.IO.File]::WriteAllBytes((Join-Path $iconsDir "128x128.png"), $png128Bytes)
Write-Host "Created 128x128.png" -ForegroundColor Green

# Copy 128x128.png as 128x128@2x.png (same file)
Copy-Item (Join-Path $iconsDir "128x128.png") (Join-Path $iconsDir "128x128@2x.png")
Write-Host "Created 128x128@2x.png" -ForegroundColor Green

# For Windows ICO file, we need a minimal valid ICO
# ICO file structure: header + directory + image data
# Minimal ICO: 6 bytes header + 16 bytes directory + minimal BMP data
$icoBytes = @(
    # ICO header
    0x00, 0x00,  # Reserved (must be 0)
    0x01, 0x00,  # Type (1 = ICO)
    0x01, 0x00,  # Number of images
    
    # Image directory entry
    0x10,        # Width (16)
    0x10,        # Height (16)
    0x00,        # Color palette (0 = no palette)
    0x00,        # Reserved
    0x01, 0x00,  # Color planes
    0x20, 0x00,  # Bits per pixel (32)
    0x40, 0x00, 0x00, 0x00,  # Image size (64 bytes)
    0x16, 0x00, 0x00, 0x00,  # Offset to image data (22 bytes from start)
    
    # BMP header (minimal 16x16 32-bit BMP)
    0x28, 0x00, 0x00, 0x00,  # Header size (40)
    0x10, 0x00, 0x00, 0x00,  # Width (16)
    0x20, 0x00, 0x00, 0x00,  # Height (32, includes both rows)
    0x01, 0x00,              # Planes (1)
    0x20, 0x00,              # Bits per pixel (32)
    0x00, 0x00, 0x00, 0x00,  # Compression (0 = none)
    0x00, 0x04, 0x00, 0x00,  # Image size (1024 bytes)
    0x00, 0x00, 0x00, 0x00,  # X pixels per meter
    0x00, 0x00, 0x00, 0x00,  # Y pixels per meter
    0x00, 0x00, 0x00, 0x00,  # Colors used
    0x00, 0x00, 0x00, 0x00   # Important colors
)

# Add pixel data (1024 bytes of transparent pixels for 16x16x4)
for ($i = 0; $i -lt 1024; $i++) {
    $icoBytes += 0x00
}

[System.IO.File]::WriteAllBytes((Join-Path $iconsDir "icon.ico"), $icoBytes)
Write-Host "Created icon.ico" -ForegroundColor Green

# For macOS ICNS, create a minimal placeholder
# ICNS is complex, so we'll create a minimal valid structure
$icnsBytes = @(
    # ICNS header
    0x69, 0x63, 0x6E, 0x73,  # "icns" magic
    0x00, 0x00, 0x00, 0x18,  # File size (24 bytes, minimal)
    
    # Icon data chunk (minimal)
    0x69, 0x63, 0x30, 0x39,  # "ic09" (512x512 icon type, but we'll use minimal)
    0x00, 0x00, 0x00, 0x08   # Chunk size (8 bytes)
)

[System.IO.File]::WriteAllBytes((Join-Path $iconsDir "icon.icns"), $icnsBytes)
Write-Host "Created icon.icns" -ForegroundColor Green

Write-Host ""
Write-Host "✓ Minimal placeholder icons created!" -ForegroundColor Green
Write-Host ""
Write-Host "Note: These are minimal placeholders for development." -ForegroundColor Yellow
Write-Host "For production builds, replace with proper icon files." -ForegroundColor Yellow
Write-Host ""
Write-Host "To create proper icons:" -ForegroundColor Cyan
Write-Host "  1. Create a 1024x1024 PNG file named 'icon.png'" -ForegroundColor White
Write-Host "  2. Run: yarn tauri icon icon.png" -ForegroundColor White

