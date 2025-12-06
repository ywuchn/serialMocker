# SerialMocker - 串口处理程序

基于 Rust + Tauri + Vite 实现的串口处理程序，支持定时发送、重复发送、消息记录等功能。

## 功能特性

- **串口通信**：支持串口的打开、关闭和参数配置（波特率、数据位、校验位、停止位）
- **消息监测**：实时显示发送和接收的消息，每条消息都带有精确的时间戳
- **定时发送**：根据配置的时间点自动发送消息，时间精确到毫秒
- **重复发送**：支持配置重复发送任务，可设置开始时间和发送间隔，持续重复发送
- **消息配置**：统一的配置界面，支持计划发送和重复发送两种模式
- **启用/禁用**：每条配置都可以单独启用或禁用
- **配置保存**：配置会保存到本地存储，支持导出为 JSON 或 TXT 格式
- **数据保存**：支持将发送和接收的数据保存到文本文件

## 开发环境要求

- Rust (最新稳定版)
- Node.js (v16 或更高版本)
- yarn

## 安装依赖

```bash
# 安装前端依赖
yarn install

# Rust 依赖会在首次构建时自动下载
```

## 开发运行

```bash
yarn tauri dev
```

## 构建应用

```bash
yarn tauri build
```

构建产物位于 `src-tauri/target/release/` 目录。

## 项目结构

```
SerialMocker/
├── src/                    # 前端代码
│   ├── main.ts            # 主入口
│   └── style.css          # 样式文件
├── src-tauri/             # Rust 后端代码
│   ├── src/
│   │   ├── main.rs        # 主入口和 Tauri 命令
│   │   ├── serial.rs      # 串口通信模块
│   │   ├── config.rs      # 配置管理模块
│   │   └── scheduler.rs   # 定时发送调度器
│   ├── Cargo.toml         # Rust 依赖配置
│   └── tauri.conf.json     # Tauri 配置
├── package.json           # 前端依赖配置
├── vite.config.ts         # Vite 配置
└── index.html             # HTML 入口
```

## 使用说明

详细使用说明请参考 `SerialMockerDescription.md` 文件。

## 技术栈

- **前端**: TypeScript + Vite
- **后端**: Rust + Tauri
- **串口库**: serialport
- **异步运行时**: tokio

## 许可证

MIT

