import { useMemo, useState } from 'preact/hooks';
import * as act from '../runtime/actions';
import { chatOutbox } from '../runtime/chatOutbox';
import { formatRelativeTime, normalizeMs } from '../runtime/time';
import { canSay, canSteerWhileBusy, canStop, runtimeLabel, type Thread, type ThreadModel } from '../runtime/threads';
import { useConversation } from '../runtime/useConversation';
import { toolBadgeStyle, toolLabel, toolMeta } from '../runtime/types';
import { RunStatus } from './RunStatus';
import { MarkdownView } from './MarkdownView';
import { _t, _tt } from '../runtime/i18n';

const placeOf = (t: Thread): string =>
  t.project || t.folder.split(/[\\/]/).filter(Boolean).pop() || _t("未归项目");

type BoardScope = 'active' | 'working' | 'open';

interface Props {
  model: ThreadModel;
  features: string[];
  onOpen: (t: Thread) => void;
  onNew: (dir?: string) => void;
  onChanged: () => void;
  onToast?: (text: string, bad?: boolean) => void;
}

/**
 * Multi-conversation live board ("并行看板"): watch multiple active AI threads side-by-side,
 * approve permission prompts inline, stop busy turns, or send quick follow-ups without switching away.
 */
export function BoardView({ model, features, onOpen, onNew, onChanged, onToast }: Props) {
  const [scope, setScope] = useState<BoardScope>('active');
  const [cols, setCols] = useState<2 | 3>(() => (window.innerWidth >= 1440 ? 3 : 2));
  const [pinnedKeys, setPinnedKeys] = useState<string[]>([]);
  const [pickingMore, setPickingMore] = useState(false);

  const activeThreads = useMemo(
    () => [...model.urgent, ...model.running, ...model.done, ...model.open],
    [model.urgent, model.running, model.done, model.open],
  );

  const visible = useMemo(() => {
    const base =
      scope === 'working'
        ? [...model.urgent, ...model.running, ...model.done]
        : scope === 'open'
          ? model.open
          : activeThreads;
    const seen = new Set(base.map((t) => t.key));
    const extras = pinnedKeys
      .map((k) => model.byKey.get(k))
      .filter((t): t is Thread => Boolean(t && !seen.has(t.key)));
    return [...base, ...extras];
  }, [scope, activeThreads, model.urgent, model.running, model.done, model.open, model.byKey, pinnedKeys]);

  const recentSaved = useMemo(
    () => model.saved.filter((t) => !pinnedKeys.includes(t.key)).slice(0, 6),
    [model.saved, pinnedKeys],
  );

  const addToBoard = (key: string) => {
    setPinnedKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };
  const removeFromBoard = (key: string) => {
    setPinnedKeys((prev) => prev.filter((k) => k !== key));
  };

  const summary = [
    model.attention.length > 0 ? _tt`${model.attention.length} 项待处理` : '',
    model.running.length > 0 ? _tt`${model.running.length} 段运行中` : '',
    model.open.length > 0 ? _tt`${model.open.length} 段已打开` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <main class="board-page">
      <header class="board-head">
        <div class="board-head-text">
          <h1>{_t("并行看板")}</h1>
          <p class="home-sub">
            {summary || _t("同屏查看多个活跃对话的实时进度，支持直接审批确认与快速追问")}
          </p>
        </div>
        <div class="board-head-acts">
          <div class="seg" role="tablist" aria-label={_t("看板范围")}>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'active'}
              class={scope === 'active' ? 'on' : ''}
              onClick={() => setScope('active')}
            >
              {_t("全部活跃 (")}{activeThreads.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'working'}
              class={scope === 'working' ? 'on' : ''}
              onClick={() => setScope('working')}
            >
              {_t("待处理与运行中 (")}{model.attention.length + model.running.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'open'}
              class={scope === 'open' ? 'on' : ''}
              onClick={() => setScope('open')}
            >
              {_t("已打开 (")}{model.open.length})
            </button>
          </div>
          <div class="seg small board-cols" role="group" aria-label={_t("列数")}>
            <button type="button" class={cols === 2 ? 'on' : ''} onClick={() => setCols(2)}>
              {_t("2 列")}</button>
            <button type="button" class={cols === 3 ? 'on' : ''} onClick={() => setCols(3)}>
              {_t("3 列")}</button>
          </div>
          {recentSaved.length > 0 && visible.length > 0 && (
            <button
              type="button"
              class={`btn quiet small${pickingMore ? ' is-on' : ''}`}
              onClick={() => setPickingMore((v) => !v)}
            >
              {pickingMore ? _t("收起列表") : _t("+ 加入对话")}
            </button>
          )}
          <button type="button" class="btn primary small" onClick={() => onNew()}>
            {_t("新建对话")}</button>
        </div>
      </header>

      <div class="board-scroll">
        {visible.length === 0 ? (
          <div class="board-empty">
            <div class="board-empty-card">
              <h2>{_t("当前没有")}{scope === 'working' ? _t("待处理或正在运行的") : scope === 'open' ? _t("已打开的") : _t("活跃的")}{_t("对话")}</h2>
              <p>
                {_t("启动多个 AI 对话后，这里会自动把它们平铺在同一画面中，方便随时查看进度、批准权限或连续派发指令。")}</p>
              <div class="row-btns center">
                <button type="button" class="btn primary" onClick={() => onNew()}>
                  {_t("新建对话")}</button>
                {scope !== 'active' && activeThreads.length > 0 && (
                  <button type="button" class="btn quiet" onClick={() => setScope('active')}>
                    {_t("查看全部活跃 (")}{activeThreads.length})
                  </button>
                )}
              </div>
            </div>

            {recentSaved.length > 0 && (
              <section class="board-recent">
                <div class="home-sec-head">
                  <h2>{_t("从最近对话加入看板")}</h2>
                  <span class="sec-count">{recentSaved.length}</span>
                </div>
                <div class="home-list-card">
                  {recentSaved.map((t) => {
                    const meta = toolMeta(t.tool);
                    return (
                      <div key={t.key} class="home-list-row">
                        <span class="tool-mark" style={toolBadgeStyle(t.tool)} title={meta.label}>
                          {meta.mono}
                        </span>
                        <span class="hl-main">
                          <span class="hl-title">{t.title}</span>
                          {t.preview && <span class="hl-preview">{t.preview}</span>}
                        </span>
                        <span class="hl-proj">{placeOf(t)}</span>
                        <button type="button" class="btn quiet small" onClick={() => addToBoard(t.key)}>
                          {_t("加入看板")}</button>
                        <button type="button" class="link-btn" onClick={() => onOpen(t)}>
                          {_t("打开")}</button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        ) : (
          <>
            {pickingMore && recentSaved.length > 0 && (
              <div class="board-picker">
                <span class="board-picker-label">{_t("点击加入看板：")}</span>
                {recentSaved.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    class="chip"
                    onClick={() => {
                      addToBoard(t.key);
                      if (recentSaved.length <= 1) setPickingMore(false);
                    }}
                  >
                    <span class="tool-mark tiny" style={toolBadgeStyle(t.tool)}>
                      {toolMeta(t.tool).mono}
                    </span>
                    {t.title}
                  </button>
                ))}
              </div>
            )}
            <div class={`board-grid cols-${cols}`}>
              {visible.map((t) => (
                <BoardTile
                  key={t.key}
                  thread={t}
                  removable={pinnedKeys.includes(t.key)}
                  features={features}
                  onOpen={() => onOpen(t)}
                  onRemove={() => removeFromBoard(t.key)}
                  onChanged={onChanged}
                  onToast={onToast}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function BoardTile({
  thread: t,
  removable,
  features,
  onOpen,
  onRemove,
  onChanged,
  onToast,
}: {
  thread: Thread;
  removable: boolean;
  features: string[];
  onOpen: () => void;
  onRemove: () => void;
  onChanged: () => void;
  onToast?: (text: string, bad?: boolean) => void;
}) {
  const conv = useConversation(t);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [openingDesktop, setOpeningDesktop] = useState(false);

  const meta = toolMeta(t.tool);
  const livePhase = t.runtime === 'chat' ? conv.phase : null;
  const phase =
    t.runtime === 'idle'
      ? t.needs === 'failed'
        ? 'failed'
        : 'ended'
      : livePhase?.state ||
        (t.needs === 'confirm' ? 'confirm' : t.terminal?.state === 'starting' ? 'starting' : t.busy ? 'busy' : 'idle');
  const since = normalizeMs(t.runtime === 'elsewhere' ? conv.asked : livePhase?.at || t.terminal?.phase_at);
  const working = phase === 'busy' || phase === 'starting';
  const stop = canStop(t);
  const say = canSay(t);
  const place = runtimeLabel(t);

  const activeAsk = useMemo(() => {
    for (let i = conv.messages.length - 1; i >= 0; i--) {
      const m = conv.messages[i];
      if (m.role === 'ask') {
        return {
          id: m.askId || m.id,
          title: m.title || _t("等待确认"),
          text: m.text || t.preview,
          options: m.options && m.options.length > 0 ? m.options : [{ id: 'allow', label: _t("允许") }, { id: 'deny', label: _t("拒绝") }],
        };
      }
    }
    const sa = t.runtime === 'elsewhere' ? t.record?.ask || null : null;
    if (!sa) return null;
    return {
      id: sa.id,
      title: _t("等待确认"),
      text: sa.text || t.preview,
      options: sa.options && sa.options.length > 0 ? sa.options : [{ id: 'allow', label: _t("允许") }, { id: 'deny', label: _t("拒绝") }],
    };
  }, [conv.messages, t.runtime, t.record?.ask, t.preview]);

  const recentItems = useMemo(() => {
    return conv.messages
      .filter((m) => m.role === 'user' || m.role === 'assistant' || m.role === 'tool' || m.role === 'error')
      .slice(-4);
  }, [conv.messages]);

  const statusInfo =
    phase === 'confirm'
      ? { label: _t("等你确认"), cls: 'st-bad', pulse: false }
      : working
        ? { label: _t("运行中"), cls: 'st-busy', pulse: true }
        : phase === 'failed'
          ? { label: _t("出错"), cls: 'st-bad', pulse: false }
          : t.needs === 'done'
            ? { label: _t("已完成"), cls: 'st-good', pulse: false }
            : t.runtime !== 'idle'
              ? { label: place ? _tt`已打开 · ${place}` : _t("已打开"), cls: 'st-open', pulse: false }
              : { label: _t("已保存"), cls: 'st-idle', pulse: false };

  const submitQuick = async (e: Event) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || !say.ok) return;
    setSending(true);
    try {
      if (t.runtime === 'chat' && t.terminal) {
        if (working && !canSteerWhileBusy(t)) {
          chatOutbox.enqueue(t.terminal.id, text, []);
          onToast?.(_tt`已加入“${t.title}”的待发队列`);
        } else {
          await chatOutbox.sendNow(t, text, []);
          onChanged();
        }
      } else {
        await act.say(t, text, []);
        onChanged();
      }
      setDraft('');
    } catch (err: any) {
      onToast?.(err?.message || _t("发送失败"), true);
    } finally {
      setSending(false);
    }
  };

  const canOpenDesktop = t.tool === 'claude' && Boolean(t.session) && features.includes('claude-desktop-resume')
    && (t.runtime === 'idle' || (t.runtime === 'chat' && conv.messages.length > 0));

  const handleDesktopOpen = async () => {
    if (!canOpenDesktop || openingDesktop || working || phase === 'confirm') return;
    setOpeningDesktop(true);
    try {
      await act.openInClaudeDesktop(t);
      onToast?.(_t("已在 Claude 桌面端打开"));
      onChanged();
    } catch (err: any) {
      onToast?.(err?.message || _t("打开 Claude 桌面端失败"), true);
    } finally {
      setOpeningDesktop(false);
    }
  };

  const handleStop = async () => {
    try {
      await act.stop(t);
      onToast?.(_tt`已请求停止“${t.title}”`);
      onChanged();
    } catch (err: any) {
      onToast?.(err?.message || _t("停止失败"), true);
    }
  };

  const handleAnswer = async (decision: string) => {
    if (!activeAsk || answering) return;
    setAnswering(true);
    try {
      await act.answer(t, activeAsk.id, decision);
      onChanged();
    } catch (err: any) {
      onToast?.(err?.message || _t("提交确认失败"), true);
    } finally {
      setAnswering(false);
    }
  };

  return (
    <article class={`board-tile${phase === 'confirm' || phase === 'failed' ? ' is-alert' : working ? ' is-busy' : ''}`}>
      <div class="board-tile-head">
        <button type="button" class="board-tile-title" onClick={onOpen} title={_tt`打开完整对话：${t.title}`}>
          <span class="tool-mark" style={toolBadgeStyle(t.tool)} title={meta.label}>
            {meta.mono}
          </span>
          <span class="bt-meta">
            <strong>{t.title}</strong>
            <span>
              {placeOf(t)} · {toolLabel(t.tool)} · {formatRelativeTime(t.at)}
            </span>
          </span>
        </button>
        <span class={`hc-status ${statusInfo.cls}${statusInfo.pulse ? ' is-pulse' : ''}`}>
          <span class="hc-dot" aria-hidden="true" />
          {statusInfo.label}
        </span>
      </div>

      <div class="board-tile-status">
        <RunStatus key={t.terminal?.id || t.key} phase={phase} since={since}
          workingMode={livePhase ? livePhase.workingMode : t.terminal?.working_mode} />
        <span class="board-tile-acts">
          {stop.ok && (
            <button type="button" class="link-btn danger-link" onClick={handleStop}>
              {_t("停止")}</button>
          )}
          {canOpenDesktop && (
            <button
              type="button"
              class="link-btn"
              disabled={openingDesktop || working || phase === 'confirm'}
              onClick={handleDesktopOpen}
              title={working || phase === 'confirm'
                ? _t("这轮回答结束后才能在 Claude 桌面端打开")
                : _t("把这段对话导入 Claude 桌面端；以后在 Claude 桌面端也能看到并继续")}
            >
              {openingDesktop ? _t("正在打开…") : _t("桌面端")}</button>
          )}
          <button type="button" class="link-btn" onClick={onOpen}>
            {_t("全屏打开")}</button>
          {removable && (
            <button type="button" class="link-btn muted-link" onClick={onRemove} title={_t("从看板移出")}>
              {_t("移出")}</button>
          )}
        </span>
      </div>

      <div class="board-tile-body">
        {t.runtime === 'screen' ? (
          <div class="board-screen-note">
            <span>{_t("正在终端界面中运行")}</span>
            <button type="button" class="btn quiet small" onClick={onOpen}>
              {_t("打开终端查看")}</button>
          </div>
        ) : activeAsk ? (
          <div class="board-ask">
            <div class="board-ask-title">{activeAsk.title || _t("需要你的确认")}</div>
            <pre class="board-ask-text">{activeAsk.text || t.preview}</pre>
            <div class="board-ask-acts">
              {activeAsk.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  class={`btn ${opt.id === 'deny' ? 'quiet' : 'primary'} small`}
                  disabled={answering}
                  onClick={() => handleAnswer(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : conv.loading && recentItems.length === 0 ? (
          <div class="board-placeholder">{_t("正在读取最新进度…")}</div>
        ) : recentItems.length === 0 ? (
          <div class="board-placeholder">{t.preview || _t("等待开始对话…")}</div>
        ) : (
          <div class="board-feed">
            {recentItems.map((m, idx) => (
              <div key={m.id || idx} class={`bf-item role-${m.role}`}>
                <span class="bf-tag">
                  {m.role === 'user' ? _t("我") : m.role === 'tool' ? m.title || _t("步骤") : m.role === 'error' ? _t("错误") : meta.short}
                </span>
                <div class="bf-text">{m.role === 'assistant' && m.text
                  ? <MarkdownView text={m.text} />
                  : (m.text || m.output || m.title || '').trim() || '…'}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {t.runtime !== 'screen' && (
        <form class="board-reply" onSubmit={submitQuick}>
          <input
            type="text"
            value={draft}
            disabled={!say.ok || sending || phase === 'confirm'}
            placeholder={
              phase === 'confirm'
                ? _t("请先在上方回答确认请求")
                : !say.ok
                  ? say.why || _t("当前不可直接发送")
                  : working
                    ? canSteerWhileBusy(t) ? _t("补充要求（Enter 直接发送）…") : _t("补充要求（Enter 加入待发）…")
                    : _t("快速发送一条指令…")
            }
            onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
          />
          <button type="submit" class="btn primary small" disabled={!draft.trim() || sending || !say.ok || phase === 'confirm'}>
            {working && !canSteerWhileBusy(t) ? _t("待发") : _t("发送")}
          </button>
        </form>
      )}
    </article>
  );
}
