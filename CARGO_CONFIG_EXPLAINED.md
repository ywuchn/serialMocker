# Cargo 配置文件说明

## 配置文件位置

Cargo 的全局配置文件位于：

**Windows:**
```
C:\Users\<你的用户名>\.cargo\config
或
C:\Users\<你的用户名>\.cargo\config.toml  (新格式，推荐)
```

**Linux/macOS:**
```
~/.cargo/config
或
~/.cargo/config.toml
```

## 配置文件格式

Cargo 支持两种格式：
- **旧格式**: `config` (INI 格式，已弃用)
- **新格式**: `config.toml` (TOML 格式，推荐)

> ⚠️ **注意**: Cargo 1.39+ 推荐使用 `config.toml` 格式。旧格式 `config` 仍然支持，但会显示警告。

## 原来的配置问题

您原来的配置文件显示：

```toml
replace-with = 'ustc'  # ❌ 这里被设置成了 USTC，但您想用清华镜像
```

虽然配置文件中**已经定义了清华镜像**（`[source.tuna]`），但 `replace-with` 参数被设置成了 `'ustc'`，导致实际使用的是 USTC 镜像。

## 可能的原因

USTC 配置可能是在以下情况下被添加或修改的：

1. **某个 Rust 工具或脚本自动修改**
   - 某些 Rust 开发工具可能会自动配置镜像源
   - 某些安装脚本可能会添加多个镜像源配置

2. **手动编辑时误改**
   - 在编辑配置文件时，可能不小心修改了 `replace-with` 的值

3. **从教程或脚本复制配置**
   - 从网上的教程或脚本复制配置时，可能包含了 USTC 配置
   - 某些一键配置脚本可能会添加多个镜像源

4. **配置文件被覆盖**
   - 某个工具重新生成了配置文件，使用了默认的 USTC 配置

## 当前配置（已修复）

现在配置已正确设置为使用清华镜像：

```toml
[source.crates-io]
registry = "https://github.com/rust-lang/crates.io-index"

# 切换到清华镜像（更稳定）
replace-with = 'tuna'  # ✅ 正确设置为清华镜像

# 清华大学镜像
[source.tuna]
registry = "https://mirrors.tuna.tsinghua.edu.cn/git/crates.io-index.git"

# USTC 镜像（备用，但不会使用）
[source.ustc]
registry = "https://mirrors.ustc.edu.cn/crates.io-index"
```

## 如何避免将来再出现这个问题

### 方法 1：只保留需要的镜像源

如果您只想使用清华镜像，可以简化配置：

```toml
[source.crates-io]
registry = "https://github.com/rust-lang/crates.io-index"

replace-with = 'tuna'

[source.tuna]
registry = "https://mirrors.tuna.tsinghua.edu.cn/git/crates.io-index.git"
```

删除其他不需要的镜像源定义，避免混淆。

### 方法 2：定期检查配置

定期检查 `replace-with` 的值是否正确：

```powershell
# 快速检查当前使用的镜像源
type C:\Users\ywucn\.cargo\config.toml | findstr "replace-with"
```

应该显示：`replace-with = 'tuna'`

### 方法 3：使用项目级配置

如果担心全局配置被修改，可以在项目中使用项目级配置：

在项目根目录创建 `.cargo/config.toml`：

```toml
[source.crates-io]
registry = "https://github.com/rust-lang/crates.io-index"

replace-with = 'tuna'

[source.tuna]
registry = "https://mirrors.tuna.tsinghua.edu.cn/git/crates.io-index.git"
```

项目级配置的优先级高于全局配置，不会被其他工具修改。

### 方法 4：锁定配置文件

可以设置配置文件为只读（但这样可能会影响某些工具的自动更新）：

```powershell
# 设置为只读（谨慎使用）
attrib +R C:\Users\ywucn\.cargo\config.toml

# 取消只读
attrib -R C:\Users\ywucn\.cargo\config.toml
```

## 如何查看和编辑配置

### 方法 1：直接编辑文件

```powershell
# Windows - 使用记事本打开
notepad C:\Users\ywucn\.cargo\config.toml

# 或使用 VS Code
code C:\Users\ywucn\.cargo\config.toml
```

### 方法 2：使用命令行查看

```powershell
# 查看当前配置
type C:\Users\ywucn\.cargo\config.toml

# 查看当前使用的镜像源
type C:\Users\ywucn\.cargo\config.toml | findstr "replace-with"
```

### 方法 3：使用项目提供的脚本

```powershell
# 运行修复脚本（会备份原配置）
powershell -ExecutionPolicy Bypass -File fix-cargo-mirror.ps1
```

## 配置说明

### `replace-with` 参数

这个参数指定使用哪个镜像源来替代官方的 `crates-io`：

```toml
replace-with = 'tuna'  # 使用清华镜像 ✅
# 或
replace-with = 'ustc'   # 使用中科大镜像
# 或
replace-with = 'crates-io'  # 使用官方源（不替换）
```

**重要**: 即使配置文件中定义了多个镜像源，只有 `replace-with` 指定的那个会被实际使用。

### 镜像源选项

- **tuna**: 清华大学镜像（推荐，通常最稳定）✅
- **ustc**: 中科大镜像
- **sjtu**: 上海交大镜像
- **rustcc**: rustcc 社区镜像
- **crates-io**: 官方源（默认，如果网络允许）

## 验证配置

运行以下命令验证当前使用的镜像源：

```bash
# 查看 Cargo 配置
cargo config get registry

# 或尝试搜索包（如果成功，说明镜像源可用）
cargo search serde
```

## 备份文件

修复脚本会自动备份原配置文件：

```
C:\Users\ywucn\.cargo\config.backup.20251206200621  # 第一次备份
C:\Users\ywucn\.cargo\config.backup.20251206200703  # 第二次备份
```

如果需要恢复原配置，可以：

```powershell
# 恢复备份
Copy-Item C:\Users\ywucn\.cargo\config.backup.20251206200621 C:\Users\ywucn\.cargo\config.toml
```

## 总结

- ✅ **当前配置已正确**：使用清华镜像（`replace-with = 'tuna'`）
- ⚠️ **USTC 配置已保留**：作为备用源，但不会使用（因为 `replace-with` 是 `'tuna'`）
- 💡 **建议**：如果不需要其他镜像源，可以删除它们的定义，只保留清华镜像，避免混淆
