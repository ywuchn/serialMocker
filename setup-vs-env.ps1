# Visual Studio 2022 环境初始化脚本
# 用于在普通 PowerShell 中初始化 VS 环境，使 Rust 能找到 cl.exe

Write-Host "正在初始化 Visual Studio 2022 环境..." -ForegroundColor Green

# 尝试找到 Visual Studio 2022
$vsPaths = @(
    "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files (x86)\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files (x86)\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvarsall.bat",
    "C:\Program Files (x86)\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvarsall.bat"
)

$vcvarsPath = $null
foreach ($path in $vsPaths) {
    if (Test-Path $path) {
        $vcvarsPath = $path
        break
    }
}

if (-not $vcvarsPath) {
    Write-Host "错误: 未找到 Visual Studio 2022 安装路径" -ForegroundColor Red
    Write-Host "请确保已安装 Visual Studio 2022 并包含 '使用 C++ 的桌面开发' 工作负载" -ForegroundColor Yellow
    exit 1
}

Write-Host "找到 Visual Studio: $vcvarsPath" -ForegroundColor Green

# 使用 cmd 调用 vcvarsall.bat 并启动新的 PowerShell 会话
# 注意：这个方法需要在新的 shell 中运行
Write-Host ""
Write-Host "请使用以下方法之一：" -ForegroundColor Yellow
Write-Host ""
Write-Host "方法 1（推荐）: 使用 Visual Studio Developer Command Prompt" -ForegroundColor Cyan
Write-Host "  1. 在开始菜单搜索 'Developer Command Prompt for VS 2022'" -ForegroundColor White
Write-Host "  2. 在 Developer Command Prompt 中运行: yarn tauri dev" -ForegroundColor White
Write-Host ""
Write-Host "方法 2: 在当前 PowerShell 中运行以下命令：" -ForegroundColor Cyan
Write-Host "  cmd /k `"$vcvarsPath`" x64 && yarn tauri dev" -ForegroundColor White
Write-Host ""
Write-Host "方法 3: 手动设置环境变量（临时）" -ForegroundColor Cyan
Write-Host "  & `"$vcvarsPath`" x64" -ForegroundColor White
Write-Host "  yarn tauri dev" -ForegroundColor White
Write-Host ""

