# 仓库结构：电脑端 / 手机端

Pocket Agents 的电脑端（PC）和手机端（Mobile）在同一个仓库里，但按目录分开，互不混放；两端共用的页面与协议放在共享目录。下面这张表是准的，看目录就知道是哪一端。

## 一、电脑端（PC）

| 目录 | 是什么 |
| --- | --- |
| `agent-windows/` | **Windows 电脑端程序**（`RemoteCli.exe` 窗口 + `RemoteCliAgent.exe` 代理）：终端、对话读取、ACP / 桌面通道（Claude Code、Codex、DeepSeek Harness、Antigravity CLI 等） |
| `agent-linux/` | **Linux 电脑端代理**（Python），Ubuntu 服务器 / NUC 用 |
| `agent-rust/`、`remoted/`、`packages/` | Rust 后台代理与共享契约（基础件） |
| `relay/` | **电脑端本地中继**（`relay/server.py`、`relay.py` 等）：登录、转发与消息通道，装电脑端时一并安装 |
| `web-app/` | **电脑总控台前端源码**（Preact + Vite），构建输出到 `web/console/` |
| `tools/` | 电脑端打包 / 发布工具：`package_windows.py` 生成 Windows 安装包，图标与截图脚本 |
| `promo/` | 宣传页 |

## 二、手机端（Mobile）

| 目录 | 是什么 |
| --- | --- |
| `android/` | **Android App 源码**（WebView + 原生桥）；`build.ps1`（Windows）或 `build.sh`（Linux / macOS）打 APK |
| `ios/` | **iOS App 源码**（SwiftUI + WebView）；`project.yml` 是 XcodeGen 工程定义 |

手机端页面来自共享的 `web/`，打包时写进 App 资源（`assets/web/`）。

## 三、两端共用

| 目录 / 文件 | 是什么 |
| --- | --- |
| `web/` | 内嵌页面：手机 App 与电脑总控台都用它（`web/console/` 是总控台构建产物） |
| `docs/` | 使用说明、协议、FAQ、Linux 说明等文档 |
| `tests/` | 两端的自动化测试（Python / C# / JS 检查） |
| `relay/` | 中继协议两端共用（电脑端运行，手机端访问） |
| `public-relays.json`、`THIRD_PARTY.md`、`LICENSE` | 公共中继清单、第三方说明、许可 |

## 四、发布物（GitHub Release 资产）

| 端 | 文件 | 怎么来 |
| --- | --- | --- |
| 电脑端（Windows） | `Pocket-Agents-Setup-<版本>.exe` | `python tools/package_windows.py`（电脑端程序 + 内置 Python 中继 + 页面） |
| 手机端（Android） | `Pocket-Agents-Android.apk` | `android/build.ps1` 或 `android/build.sh` |

版本号同步维护在这些文件：`agent-windows/RemoteCliApp.cs`、`agent-windows/Setup.cs`、`relay/server.py`、`tools/package_windows.py`、`android/AndroidManifest.xml`、`ios/project.yml`。

## 五、常用构建命令

```bash
# 电脑总控台前端（输出到 web/console/）
npm --prefix web-app run build

# 电脑端 Windows 安装包（输出到 dist/Pocket-Agents-Setup-<版本>.exe）
python tools/package_windows.py

# 手机端 Android APK（输出到 dist/Pocket-Agents-Android.apk）
#   Windows：需要 JDK 11+、Android SDK（build-tools 36.0.0、platforms/android-36）与签名密钥
powershell -File android/build.ps1
#   Linux / macOS：同样需要 JAVA_HOME、ANDROID_HOME 与 ~/.remote-cli-signing 下的签名密钥
bash android/build.sh

# 手机端 iOS（需要 macOS + XcodeGen）
xcodegen -s ios/project.yml
```