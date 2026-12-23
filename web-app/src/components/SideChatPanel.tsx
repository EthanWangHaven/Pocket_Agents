import { useState } from 'preact/hooks';
import { terminalOp } from '../runtime/api';
import { useConversation } from '../runtime/useConversation';
import type { Thread } from '../runtime/threads';
import { MarkdownView } from './MarkdownView';
import { _t, _tt } from '../runtime/i18n';

interface Props {
  project: string;
  activeThread: Thread | null;
  availableTools: string[];
  features: string[];
}

/**
 * Lightweight Read-Only Side Chat inside Inspector:
 * Lets the user ask quick read-only questions alongside the main conversation without
 * polluting the main thread context or acquiring a workspace write lock (safe with CheckpointSafety).
 */
export function SideChatPanel({ project, activeThread, availableTools, features }: Props) {
  const [sideTerminalId, setSideTerminalId] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const chatTool =
    (activeThread && features.includes(`${activeThread.tool}-chat`) && activeThread.tool) ||
    availableTools.find((t) => features.includes(`${t}-chat`)) ||
    availableTools[0] ||
    '';

  const syntheticThread: Thread | null = sideTerminalId
    ? {
        key: `t:${sideTerminalId}`,
        tool: chatTool || 'claude',
        title: _t("只读旁白"),
        project,
        folder: activeThread?.folder || '',
        session: '',
        runtime: 'chat',
        busy: false,
        needs: null,
        at: Date.now(),
        preview: '',
        pinned: false,
        place: '',
        worktree: '',
        branch: '',
        team: '',
        terminal: {
          id: sideTerminalId,
          tool: chatTool || 'claude',
          dir: project,
          folder: activeThread?.folder || '',
          title: _t("只读旁白"),
          state: 'running',
          form: 'chat',
          mode: 'read',
          seq: 0,
          created: Date.now(),
        },
        record: null,
      }
    : null;

  const conv = useConversation(syntheticThread);

  const askSideQuestion = async () => {
    const prompt = question.trim();
    if (!prompt || busy || !project || !chatTool) return;
    setBusy(true);
    setError('');
    try {
      let tid = sideTerminalId;
      if (!tid) {
        const res = await terminalOp({
          action: 'start',
          tool: chatTool,
          dir: project,
          form: 'chat',
          mode: 'read',
          title: _tt`只读旁白 · ${project}`,
          text: prompt,
        });
        tid = String(res?.terminal || '');
        if (!tid) throw new Error(_t("未能启动只读旁白会话"));
        setSideTerminalId(tid);
      } else {
        await terminalOp({ action: 'send', terminal: tid, text: prompt });
      }
      setQuestion('');
    } catch (err: any) {
      setError(err?.message || _t("只读提问未能发出"));
    } finally {
      setBusy(false);
    }
  };

  const resetSide = async () => {
    const tid = sideTerminalId;
    setSideTerminalId('');
    setError('');
    if (tid) {
      terminalOp({ action: 'close', terminal: tid }).catch(() => {});
    }
  };

  if (!project) {
    return <div class="pane-empty">{_t("先打开一段对话或选择项目，即可在这里发起不影响主对话的只读旁白提问。")}</div>;
  }

  return (
    <div class="side-chat">
      <div class="side-chat-head">
        <span class="side-chat-badge">{_t("只读模式")}</span>
        <span class="side-chat-note">{_t("不改文件 · 不污染主对话")}</span>
        {sideTerminalId && (
          <button type="button" class="link-btn" onClick={resetSide}>
            {_t("清空重来")}</button>
        )}
      </div>

      {error && <div class="banner bad">{error}</div>}

      <div class="side-chat-msgs">
        {conv.messages.length === 0 ? (
          <div class="pane-empty">
            {_t("在这里随时询问代码逻辑、架构或排查思路，AI 以只读权限回答，不会改动工作区文件。")}</div>
        ) : (
          conv.messages
            .filter((m) => m.role === 'user' || m.role === 'assistant' || m.role === 'error')
            .map((m) => (
              <div key={m.id} class={`side-chat-msg is-${m.role}`}>
                {m.role === 'user' ? (
                  <div class="side-chat-user">{m.text}</div>
                ) : m.role === 'error' ? (
                  <div class="banner bad">{m.text}</div>
                ) : (
                  <MarkdownView text={m.text} />
                )}
              </div>
            ))
        )}
      </div>

      <form
        class="side-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          askSideQuestion();
        }}
      >
        <textarea
          rows={2}
          value={question}
          placeholder={chatTool ? _tt`向 ${chatTool} 发起只读提问…（Enter 发送）` : _t("当前未检测到可用 AI 工具")}
          disabled={busy || !chatTool}
          onInput={(e) => setQuestion((e.target as HTMLTextAreaElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
              e.preventDefault();
              askSideQuestion();
            }
          }}
        />
        <button type="submit" class="btn primary small" disabled={busy || !question.trim() || !chatTool}>
          {busy ? _t("发送中…") : _t("提问")}
        </button>
      </form>
    </div>
  );
}
