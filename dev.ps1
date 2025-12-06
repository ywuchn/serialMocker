# SerialMocker 开发启动脚本
# 自动初始化 Visual Studio 环境并启动开发服务器

Write-Host "SerialMocker 开发环境启动脚本" -ForegroundColor Green
Write-Host "================================" -ForegroundColor Green
Write-Host ""

# 尝试找到 Visual Studio 2022
$vsPaths = @(
    "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvarsall.bat"
)

$vcvarsPath = $null
foreach ($path in $vsPaths) {
    if (Test-Path $path) {
        $vcvarsPath = $path
        break
    }
}

if (-not $vcvarsPath) {
    Write-Host "错误: 未找到 Visual Studio 2022" -ForegroundColor Red
    Write-Host "请确保已安装 Visual Studio 2022 并包含 '使用 C++ 的桌面开发' 工作负载" -ForegroundColor Yellow
    exit 1
}

Write-Host "找到 Visual Studio 2022" -ForegroundColor Green
Write-Host "正在启动开发服务器..." -ForegroundColor Cyan
Write-Host ""

# 使用 cmd 启动，先初始化 VS 环境，然后运行 yarn tauri dev
cmd /c "`"$vcvarsPath`" x64 >nul 2>&1 && yarn tauri dev"

