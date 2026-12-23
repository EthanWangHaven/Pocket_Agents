
import { _t } from './i18n';
export interface AgentCatalogEntry {
  id: string;
  name: string;
  note: string;
  /** PowerShell command that installs it on Windows; empty where there is no single command (a desktop app, or docs only). */
  command?: string;
  docs: string;
}

/**
 * The agents Pocket Agents talks to, in the order the device page lists them. Install commands are the ones the
 * agents' own documentation gives (borrowed from the open-source Agents Anywhere catalog).
 */
export const AGENT_CATALOG: AgentCatalogEntry[] = [
  { id: 'claude', name: 'Claude Code', note: _t("对话、确认请求与终端"), command: 'irm https://claude.ai/install.ps1 | iex', docs: 'https://code.claude.com/docs/en/setup' },
  { id: 'codex', name: 'Codex', note: _t("对话、队列与桌面版"), command: 'npm install -g @openai/codex', docs: 'https://developers.openai.com/codex/cli/' },
  { id: 'dsh', name: 'DeepSeek Harness', note: _t("DSH NEXT 的对话与 ACP 桥接"), docs: 'https://github.com/anywhere-labs/dsh-agent-bridge' },
  { id: 'agy', name: 'Antigravity CLI', note: _t("对话与终端"), command: 'irm https://antigravity.google/cli/install.ps1 | iex', docs: 'https://antigravity.google/docs/getting-started?tab=cli' },
  { id: 'gemini', name: 'Gemini CLI', note: _t("对话与终端"), command: 'npm install -g @google/gemini-cli', docs: 'https://github.com/google-gemini/gemini-cli' },
  { id: 'opencode', name: 'OpenCode', note: _t("对话与终端"), command: 'npm install -g @opencode/cli', docs: 'https://opencode.ai/docs' },
  { id: 'cursor', name: 'Cursor Agent', note: _t("对话与终端"), command: "irm 'https://cursor.com/install?win32=true' | iex", docs: 'https://cursor.com/docs/cli/installation' },
  { id: 'qoder', name: 'Qoder', note: _t("对话与终端"), command: 'irm https://qoder.com/install.ps1 | iex', docs: 'https://qoder.com/cli' },
  { id: 'cline', name: 'Cline', note: _t("对话与终端"), command: 'npm install -g cline', docs: 'https://docs.cline.bot' },
  { id: 'pi', name: 'Pi', note: _t("对话与终端"), command: 'irm https://pi.dev/install.ps1 | iex', docs: 'https://pi.dev' },
  { id: 'kiro', name: 'Kiro CLI', note: _t("对话与终端"), docs: 'https://kiro.dev/docs/cli/' },
  { id: 'copilot', name: 'Copilot CLI', note: _t("对话与终端"), command: 'npm install -g @github/copilot', docs: 'https://docs.github.com/en/copilot/how-tos/copilot-cli' },
  { id: 'qwen', name: 'Qwen Code', note: _t("对话与终端"), command: 'irm https://qwen-code-assets.oss-cn-hangzhou.aliyuncs.com/installation/install-qwen-standalone.ps1 | iex', docs: 'https://qwenlm.github.io/qwen-code-docs/en/users/quickstart/' },
  { id: 'kimi', name: 'Kimi Code', note: _t("对话与终端"), command: 'irm https://code.kimi.com/kimi-code/install.ps1 | iex', docs: 'https://moonshotai.github.io/kimi-code/en/guides/getting-started.html' },
  { id: 'minimax', name: 'MiniMax Code', note: _t("对话与终端"), command: 'irm https://filecdn.minimax.chat/public/install.ps1 | iex', docs: 'https://github.com/MiniMax-AI/minimax-code' },
  { id: 'goose', name: 'Goose', note: _t("对话与终端"), command: "$d = Join-Path $env:USERPROFILE '.local\\bin'; New-Item -ItemType Directory -Force -Path $d | Out-Null; $z = Join-Path $env:TEMP 'goose-win.zip'; $t = Join-Path $env:TEMP 'goose-extract'; Invoke-WebRequest -UseBasicParsing 'https://github.com/aaif-goose/goose/releases/download/stable/goose-x86_64-pc-windows-msvc.zip' -OutFile $z; Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $t; Expand-Archive -Force $z $t; Get-ChildItem -Path $t -Recurse -Filter 'goose.exe' | Select-Object -First 1 | Copy-Item -Destination (Join-Path $d 'goose.exe') -Force; Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $z,$t", docs: 'https://goose-docs.ai/docs/getting-started/installation' },
  { id: 'kilo', name: 'Kilo Code', note: _t("对话与终端"), command: 'npm install -g @kilocode/cli', docs: 'https://kilo.ai/docs/cli' },
  { id: 'omp', name: 'Oh My Pi', note: _t("对话与终端"), command: 'irm https://omp.sh/install.ps1 | iex', docs: 'https://omp.sh' },
  { id: 'auggie', name: 'Auggie', note: _t("对话与终端"), command: 'npm install -g @augmentcode/auggie', docs: 'https://docs.augmentcode.com/cli/overview' },
  { id: 'codebuddy', name: 'CodeBuddy', note: _t("对话与终端"), command: 'npm install -g @tencent-ai/codebuddy-code', docs: 'https://www.codebuddy.ai/cli' },
];