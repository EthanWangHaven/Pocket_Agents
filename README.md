<div align="center">

<img src="docs/images/hero.png" alt="Pocket Agents：手机上的工作台、对话窗口和新对话页" width="100%">

# Pocket Agents

**在手机上接着用电脑里的 Claude Code、Codex、DeepSeek Harness 和其他 AI 编程工具。**

电脑上跑着任务，你离开工位也能看进度、接着发消息、回答确认请求、停止回答——对话始终留在电脑上原来那个工具里。

[![最新版本](https://img.shields.io/github/v/release/EthanWangHaven/Pocket_Agents?label=Release)](https://github.com/EthanWangHaven/Pocket_Agents/releases/latest)
[![下载量](https://img.shields.io/github/downloads/EthanWangHaven/Pocket_Agents/total?label=Downloads)](https://github.com/EthanWangHaven/Pocket_Agents/releases)
![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%20%7C%20Android%20%7C%20iOS%20%7C%20Linux-2f6fe4)
[![许可：MIT](https://img.shields.io/github/license/EthanWangHaven/Pocket_Agents)](LICENSE)

[下载](#下载与安装) · [三步开始](#三步开始) · [支持的-ai-工具](#一个工作台驱动电脑上的全部-ai-工具) · [连接方式](#连接方式不止局域网) · [产品宣传页](https://ethanwanghaven.github.io/apps/pocket-agents/index.html#top) · [帮助](docs/HELP.md) · [仓库结构](docs/STRUCTURE.md)

</div>

Pocket Agents 由电脑端程序和手机 App 组成：电脑端发现并驱动你电脑上已经装好、登录好的 AI 工具，手机通过局域网直连、公网隧道或自建中转接上这台电脑。**任务在电脑上执行，手机只负责看和说**；不提供模型服务，也不托管账号。

---

## 一个工作台，驱动电脑上的全部 AI 工具

| # | AI 工具 | 接入方式 | 说明 |
| --- | --- | --- | --- |
| 1 | **Claude Code** | 原生（CLI / 桌面版 / hook） | 对话、权限确认、停止、终端 |
| 2 | **Codex** | 原生（app-server / 桌面版 / 队列） | 对话、队列、桌面版接管 |
| 3 | **DeepSeek Harness（DSH NEXT）** | ACP 桥接 | 识别 DSH 对话，消息直接进入运行中的 DSH |
| 4 | **Antigravity CLI** | ACP + 桌面版通道 | 对话与终端 |
| 5 | **Gemini CLI** | ACP | 对话与终端 |
| 6 | **OpenCode** | ACP | 对话与终端 |
| 7 | **Cursor Agent** | ACP | 对话与终端 |
| 8 | **Qoder** | ACP | 对话与终端 |
| 9 | **Cline** | ACP | 对话与终端 |
| 10 | **Pi** | 原生 JSONL-RPC | 对话与终端 |
| 11 | **Kiro CLI** | ACP | 对话与终端 |
| 12 | **GitHub Copilot CLI** | ACP | 对话与终端 |
| 13 | **Qwen Code** | ACP | 对话与终端 |
| 14 | **Kimi Code** | ACP | 对话与终端 |
| 15 | **MiniMax Code** | ACP | 对话与终端 |
| 16 | **Goose** | ACP | 对话与终端 |
| 17 | **Kilo Code** | ACP | 对话与终端 |
| 18 | **Oh My Pi（omp）** | ACP | 对话与终端 |
| 19 | **Auggie** | ACP | 对话与终端 |
| 20 | **CodeBuddy** | ACP | 对话与终端 |

> 已安装的工具会自动出现在新对话和左侧列表里，不需要在手机上重新登录或配置。尚未安装的工具，可以在电脑端 **设置 → 设备管理** 里一键查看并复制官方安装命令。各工具的能力取决于它自己的协议和账号。

---

## 手机端：离开电脑，也能接着用

<p align="center"><img src="docs/images/workbench-guide.png" alt="手机端工作台：等你确认、正在运行、已打开、刚完成" width="92%"></p>

手机 App（Android / iOS）扫码连上电脑后，能看到电脑上所有正在运行的对话和终端：

- **工作台**：按「等你确认 / 正在运行 / 已打开 / 刚完成」分区，哪些在等你一眼就能看到
- **接着发消息**：发到电脑上原来的那段对话里——Claude Code、Codex 桌面版、DSH、Antigravity 都一样
- **回答确认**：AI 请求权限或提问时，手机上直接点允许 / 拒绝 / 选择
- **停止回答**：不用等回到电脑前
- **完整终端**：手机上打开与电脑共用的真实终端

<p align="center"><img src="docs/images/conversation-guide.png" alt="手机端对话窗口：查看过程、发消息、停止回答" width="92%"></p>

<p align="center"><img src="docs/images/together-guide.png" alt="多 AI 协作、定时接力" width="92%"></p>

<p align="center"><img src="docs/images/me-guide.png" alt="我的：今日与近 7 天的工作统计" width="92%"></p>

---

## 电脑端：简洁的 iOS / Codex 风格总控台

Windows 电脑端打开就是 Pocket Agents 总控台，侧边栏 + 工作区，浅色 / 深色 / 跟随系统三套主题；**第一次打开会有 5 页新手引导**，讲清楚怎么装工具、怎么连手机，之后不再出现。

<p align="center"><img src="docs/images/console-overview.png" alt="电脑总控台：工作台与对话总览" width="92%"></p>

<p align="center">
  <img src="docs/images/console-thread.png" alt="电脑总控台：对话窗口" width="49%">
  <img src="docs/images/console-board.png" alt="电脑总控台：并行看板" width="49%">
</p>

<p align="center"><img src="docs/images/console-settings.png" alt="电脑总控台：设置" width="92%"></p>

<p align="center"><img src="docs/images/console-devices.png" alt="电脑总控台：设备管理与 20 种 AI 工具" width="92%"></p>

左下角 **设置** 里有四栏：

- **通用**：外观主题（浅色 / 深色 / 跟随系统）、界面语言（简体中文 / English）、最近对话数量、电脑端版本与更新、连接模式与配置参考（原来的侧边栏连接模式收纳到这里）
- **手机连接**：选择局域网 / 公网隧道 / 公共中转 / 自建中转，显示手机扫码二维码与连接地址
- **设备管理**：所有 AI 工具的安装情况；没装的点「安装」给出官方安装命令，一键复制；下方是设备信息（设备名、版本、环境编号、当前线路、在线状态）
- **帮助**：连接、发消息、安装工具、权限确认的常见问题

---

## 连接方式：不止局域网

<p align="center"><img src="docs/images/connections.png" alt="四种连接方式：局域网、公网隧道、自建中转、公共中转" width="92%"></p>

| 你的情况 | 选择 | 说明 |
| --- | --- | --- |
| 手机和电脑在同一个 Wi‑Fi | **局域网直连** | 延迟最低；不需要账号，也不经过任何服务器 |
| 电脑在校园网 / 公司内网，人在外面 | **公网隧道** | 电脑端一键开出临时 HTTPS 地址，手机用这个地址连，无需注册 |
| 有自己的服务器或常开的电脑 | **自建中转** | 地址固定，见 [自己部署中转](docs/SELF_HOSTING.md)；也可以配合 Tailscale 使用 |
| 想和别人共用中转 | **公共中转** | 自行部署公共中转并维护 `public-relays.json` |

连接方式随时可以在电脑端 **设置 → 通用 → 连接模式** 里切换，手机端不用重新配对。

---

## 核心能力一览

| 你想做的事 | Pocket Agents 里怎么做 |
| --- | --- |
| **管好电脑上的 20 种 AI 工具** | 自动发现已安装的工具；新对话里直接选；设备管理里给出未安装工具的安装命令 |
| **在手机上接着说** | 消息送到电脑上原来的对话（Claude / Codex / DSH / Antigravity …），回答也留在原来那里 |
| **远程审批** | Claude Code、Codex 的权限确认与提问同时出现在电脑端和手机端，哪边先答都算数 |
| **多 AI 协作** | 交给另一个 AI 接力、同时提问、定时提问、自动按计划接力、并行看板 |
| **多种连接方式** | 局域网直连、公网隧道、自建中转、公共中转、Tailscale，按网络环境任选 |
| **真实终端与文件** | 手机上打开电脑上的真实终端；查看项目文件、Git 改动与差异 |
| **工作统计** | 今日与近 7 / 30 天的提问、对话、工作时长、首次响应时间 |
| **第一次就上手** | 电脑端总控台与 Android 手机端都有 5 页新手引导，跟着主题走（深色 / 浅色），只出现一次 |

<p align="center"><img src="docs/images/how-it-works.png" alt="任务在电脑上运行：电脑端发现对话，经连接线路交给手机 App" width="92%"></p>

---

## 下载与安装

| 平台 | 获取 | 说明 |
| --- | --- | --- |
| **Windows 10 / 11（x64）** | [GitHub Releases](https://github.com/EthanWangHaven/Pocket_Agents/releases/latest) · `Pocket-Agents-Setup-<版本>.exe` | 一键安装，无需管理员权限；内含电脑端程序、本地中继与总控台 |
| **Android 8.0+** | [GitHub Releases](https://github.com/EthanWangHaven/Pocket_Agents/releases/latest) · `Pocket-Agents-Android.apk` | 扫码添加电脑 |
| **iOS 16+** | [GitHub Releases](https://github.com/EthanWangHaven/Pocket_Agents/releases) · `Pocket-Agents-iOS.ipa` | 未签名 IPA，需要 AltStore / SideStore 等工具签名安装 |
| **Linux 电脑端** | 见 [Linux 说明](docs/LINUX.md) | 后台电脑端，支持终端与文件 |

> 电脑端和手机端使用同一大版本；升级时两端一起更新即可。Android 安装包使用固定签名密钥，可覆盖安装。

---

## 三步开始

1. **装电脑端**：下载并打开 Pocket Agents，第一次会看到 5 页新手引导；选择一种连接方式（局域网 / 公网隧道 / 自建中转），窗口会出现配对二维码。
2. **手机扫码**：Android 点「扫码添加电脑」、iPhone 点「扫码连接电脑」，扫电脑窗口里的二维码，自动配对。
3. **开始用**：在电脑上照常用你的 AI 工具，手机上就能看到它的对话并接着发消息。

需要更多细节：见 [使用说明](docs/GUIDE.md) 与 [帮助文档](docs/HELP.md)。

---

## 安全与隐私

- 对话内容、项目文件、设置都保存在你自己的电脑上
- 局域网直连时，手机与电脑直接通信，不经过任何服务器
- 公网隧道与自建中转使用 HTTPS；密码以本机加密方式保存（Windows DPAPI）
- Pocket Agents 不提供模型服务、不托管账号，也不会上传你的对话内容到第三方

---

## 仓库结构：电脑端 / 手机端

电脑端与手机端的源码在同一个仓库里，按目录分开存放，互不混放；完整的目录说明与构建命令见 [仓库结构](docs/STRUCTURE.md)。

| 端 | 目录 | 是什么 |
| --- | --- | --- |
| 电脑端（PC） | `agent-windows/`、`relay/`、`web-app/`、`tools/` | Windows 电脑端程序、本地中继、总控台前端、打包工具 |
| 电脑端（Linux） | `agent-linux/`、`agent-rust/`、`remoted/`、`packages/` | Linux 电脑端代理与 Rust 基础件 |
| 手机端（Mobile） | `android/`、`ios/` | Android / iOS 手机 App 源码 |
| 两端共用 | `web/`、`docs/`、`tests/` | 手机 App 与电脑总控台共用的内嵌页面、文档与测试 |

发布物也按端区分：电脑端是 `Pocket-Agents-Setup-<版本>.exe`，手机端是 `Pocket-Agents-Android.apk`，两者一起放在每个 [Release](https://github.com/EthanWangHaven/Pocket_Agents/releases) 里。

---

## 文档

| 文档 | 内容 |
| --- | --- |
| [帮助文档](docs/HELP.md) | 连接、发消息、工具安装、权限确认、常见问题 |
| [使用说明](docs/GUIDE.md) | 安装、总控台、手动协作、终端、文件、更新与卸载 |
| [常见问题](docs/FAQ.md) | 连接失败、消息发不出去、确认和对话的细节 |
| [模型的接入](docs/MODELS.md) | 各工具的模型与思考深度选择 |
| [Linux 电脑端](docs/LINUX.md) | 安装命令、后台服务和平台差异 |
| [自己部署中转](docs/SELF_HOSTING.md) | 服务部署、HTTPS 和公共中转运营 |
| [仓库结构](docs/STRUCTURE.md) | 电脑端 / 手机端源码目录与构建命令 |
| [组成、构建和测试](docs/DEVELOPMENT.md) | 项目结构与测试入口 |
| [接口协议](docs/PROTOCOL.md) | 电脑端、手机端与中转之间的接口约定 |

---

## 许可

[MIT](LICENSE)，第三方组件见 [THIRD_PARTY.md](THIRD_PARTY.md)。Claude Code、Codex 等是各自厂商的产品，Pocket Agents 只驱动你电脑上已经安装的那些工具。
