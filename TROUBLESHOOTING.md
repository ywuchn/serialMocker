# 故障排除指南

## Yarn 与 Tauri CLI 的兼容性问题

如果您在使用 `yarn tauri dev` 时遇到以下错误：

```
Error: Cannot find native binding
Error: The parameter is incorrect
ERR_DLOPEN_FAILED
```

这是因为 Yarn 在处理 Tauri CLI 的可选依赖（原生绑定）时存在问题。

## 解决方案

### 方案 1：使用 npm 安装依赖（推荐）

虽然您更喜欢使用 yarn，但为了确保原生绑定正确安装，可以先用 npm 安装依赖：

```bash
# 删除现有的 node_modules
rmdir /s /q node_modules
del yarn.lock

# 使用 npm 安装依赖（确保原生绑定正确安装）
npm install

# 之后可以使用 yarn 运行脚本
yarn tauri dev
```

### 方案 2：手动安装原生绑定

```bash
# 先安装基础依赖
yarn install

# 手动安装 Windows 原生绑定
yarn add -D @tauri-apps/cli-win32-x64-msvc

# 然后尝试运行
yarn tauri dev
```

### 方案 3：使用 npm 运行 Tauri 命令

如果上述方案都不行，可以临时使用 npm：

```bash
npm run tauri dev
```

### 方案 4：更新到 Yarn 2+（Berry）

Yarn 2+ 对可选依赖的处理更好：

```bash
yarn set version stable
yarn install
yarn tauri dev
```

## 其他可能的问题

### Node.js 版本兼容性

Tauri CLI 可能与某些 Node.js 版本不兼容。如果问题持续，可以尝试：
- Node.js 18.x LTS
- Node.js 20.x LTS

### 路径长度问题

Windows 的路径长度限制可能导致问题。如果项目路径很长，考虑：
- 将项目移到更短的路径（如 `C:\dev\SerialMocker`）
- 启用 Windows 长路径支持

## 验证安装

安装完成后，验证 Tauri CLI 是否正常工作：

```bash
# 使用 npm
npx tauri --version

# 或使用 yarn（如果已修复）
yarn tauri --version
```

## Visual Studio 2022 找不到 cl.exe

如果您在使用 `yarn tauri dev` 时遇到以下错误：

```
error: linker `link.exe` not found
error: could not find `cl.exe`
```

这是因为 Rust 需要 Microsoft Visual C++ 编译器，但环境变量没有正确设置。

### 解决方案

#### 方案 1：使用 Visual Studio Developer Command Prompt（推荐）

1. 打开 **Visual Studio 2022** 的 **Developer Command Prompt** 或 **Developer PowerShell**
   - 在开始菜单搜索 "Developer Command Prompt for VS 2022" 或 "Developer PowerShell for VS 2022"
2. 在 Developer Command Prompt 中导航到项目目录：
   ```bash
   cd C:\workspace\SerialMocker
   ```
3. 运行开发命令：
   ```bash
   yarn tauri dev
   ```

#### 方案 2：使用提供的初始化脚本

项目根目录提供了一个 `setup-vs-env.ps1` 脚本，可以在普通 PowerShell 中初始化 Visual Studio 环境：

```powershell
# 在 PowerShell 中运行
.\setup-vs-env.ps1
yarn tauri dev
```

#### 方案 3：手动设置环境变量

在 PowerShell 中运行以下命令（根据您的 VS 版本调整路径）：

```powershell
# Community 版本
& "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvarsall.bat" x64

# Professional 版本
& "C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvarsall.bat" x64

# Enterprise 版本
& "C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvarsall.bat" x64
```

#### 方案 4：确保安装了 C++ 工作负载

如果上述方案都不行，请确保 Visual Studio 2022 安装了 **"使用 C++ 的桌面开发"** 工作负载：

1. 打开 Visual Studio Installer
2. 点击 Visual Studio 2022 的"修改"
3. 确保勾选了 **"使用 C++ 的桌面开发"** 工作负载
4. 点击"修改"完成安装

#### 方案 5：安装 Visual Studio Build Tools

如果不想安装完整的 Visual Studio，可以只安装 Build Tools：

1. 下载 [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022)
2. 安装时选择 **"使用 C++ 的桌面开发"** 工作负载

## Cargo 镜像源连接失败

如果您在使用 `yarn tauri dev` 时遇到以下错误：

```
error: Unable to update registry `crates-io`
failed to connect to mirrors.ustc.edu.cn
```

这是因为 Cargo 配置使用了无法访问的镜像源（如 USTC 镜像）。

### 解决方案

#### 方案 1：使用提供的修复脚本（推荐）

项目根目录提供了 `fix-cargo-mirror.ps1` 脚本，可以自动修复镜像配置：

```powershell
powershell -ExecutionPolicy Bypass -File fix-cargo-mirror.ps1
```

这个脚本会将镜像源切换到清华镜像（更稳定）。

#### 方案 2：手动修改 Cargo 配置

编辑 `C:\Users\<你的用户名>\.cargo\config` 文件，将 `replace-with` 改为可用的镜像：

```toml
[source.crates-io]
registry = "https://github.com/rust-lang/crates.io-index"

# 使用清华镜像
replace-with = 'tuna'

[source.tuna]
registry = "https://mirrors.tuna.tsinghua.edu.cn/git/crates.io-index.git"
```

或者直接使用官方源（如果网络允许）：

```toml
[source.crates-io]
registry = "https://github.com/rust-lang/crates.io-index"
# 不设置 replace-with，直接使用官方源
```

#### 方案 3：临时使用官方源

如果只是想临时解决，可以删除或重命名配置文件：

```powershell
# 备份现有配置
Move-Item "$env:USERPROFILE\.cargo\config" "$env:USERPROFILE\.cargo\config.backup"

# 然后重新运行
yarn tauri dev
```

#### 方案 4：使用 HTTPS 协议的镜像

如果使用 USTC 镜像，确保使用 HTTPS 而不是 Git 协议：

```toml
[source.ustc]
registry = "https://mirrors.ustc.edu.cn/crates.io-index"
# 而不是 git://mirrors.ustc.edu.cn/crates.io-index
```

## Windows 打包错误：并行配置不正确

如果您在使用 `yarn tauri build` 时遇到以下错误：

```
failed to bundle project `应用程序无法启动，因为应用程序的并行配置不正确。有关详细信息，请参阅应用程序事件日志，或使用命令行 sxstrace.exe 工具。 (os error 14001)`
```

这是因为 Windows 打包工具（WiX Toolset 的 `candle.exe`）需要 Visual C++ 运行时库，但系统找不到或版本不匹配。

### 解决方案

#### 方案 1：只构建可执行文件（推荐，最简单）

修改 `src-tauri/tauri.conf.json`，将 `targets` 从 `"all"` 改为只构建可执行文件：

```json
"bundle": {
  "active": true,
  "targets": ["app"],  // 只构建可执行文件，跳过安装包
  "icon": [
    "icons/32x32.png",
    "icons/128x128.png",
    "icons/128x128@2x.png",
    "icons/icon.icns",
    "icons/icon.ico"
  ]
}
```

这样构建后，可执行文件位于 `src-tauri/target/release/serialmocker.exe`，可以直接运行。

#### 方案 2：安装 Visual C++ Redistributable

1. 下载并安装 [Microsoft Visual C++ Redistributable](https://aka.ms/vs/17/release/vc_redist.x64.exe)
2. 重新运行 `yarn tauri build`

#### 方案 3：在 Visual Studio Developer Command Prompt 中构建

1. 打开 **Visual Studio 2022** 的 **Developer Command Prompt** 或 **Developer PowerShell**
2. 导航到项目目录并运行：
   ```bash
   yarn tauri build
   ```

#### 方案 4：只构建特定格式

如果您需要安装包，可以只构建 NSIS 安装程序（不需要 WiX）：

```json
"bundle": {
  "active": true,
  "targets": ["nsis"],  // 只构建 NSIS 安装程序
  "icon": [
    "icons/32x32.png",
    "icons/128x128.png",
    "icons/128x128@2x.png",
    "icons/icon.icns",
    "icons/icon.ico"
  ]
}
```

注意：NSIS 需要额外安装，如果未安装会提示错误。

### 推荐方案

对于大多数用户，**方案 1**（只构建可执行文件）是最简单且最实用的方案。可执行文件可以直接运行，无需安装。

