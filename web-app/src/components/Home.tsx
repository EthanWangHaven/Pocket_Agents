import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { workAction } from '../runtime/api';
import { formatExactTime, formatRelativeTime, getRecencyTier, startOfToday } from '../runtime/time';
import { useAutomations } from '../runtime/useAutomations';
import { PagedGrid } from './PagedGrid';
import { canArchive, canEnd, canStop, isChatTool, runtimeLabel, type Thread, type ThreadModel } from '../runtime/threads';
import {
  toolBadgeStyle,
  toolLabel,
  toolMeta,
  type ChainEntry,
  type DeviceInfo,
  type ScheduleEntry,
  type TeamCardEntry,
} from '../runtime/types';
import { ChainDialog, ScheduleDialog, automatableThreads } from './AutomationModals';
import { _t, _tt } from '../runtime/i18n';

export type HomeView = 'all' | 'history' | 'attention' | 'running' | 'open' | 'today' | 'teams' | 'schedules' | 'chains';

interface Props {
  device: DeviceInfo | null;
  connected: boolean;
  model: ThreadModel;
  view: HomeView;
  picked: Record<string, boolean>;
  onView: (view: HomeView) => void;
  onAutoCount?: (count: number) => void;
  onOpen: (t: Thread) => void;
  onPick: (t: Thread, range: boolean, order?: string[]) => void;
  onPickMany: (keys: string[]) => void;
  onClearPicked: () => void;
  onBatchAction: (action: 'stop' | 'read' | 'archive' | 'end', threads: Thread[]) => void;
  onMenu: (t: Thread, e: MouseEvent) => void;
  onOpenTeam: (card: TeamCardEntry) => void;
  onNew: (dir?: string) => void;
  onNewTeam: (dir?: string) => void;
  onAddProject: () => void;
  onSettings?: () => void;
  onSeenAll?: () => void;
  onToast?: (text: string, bad?: boolean) => void;
  onChanged?: () => void;
}

const NEED_STATUS: Record<string, { label: string; cls: string }> = {
  confirm: { label: _t("等你确认"), cls: 'st-bad' },
  failed: { label: _t("出错了"), cls: 'st-bad' },
  done: { label: _t("已完成"), cls: 'st-good' },
};

const TEAM_MODE: Record<string, string> = { lead: _t("分工协作"), review: _t("写审协作"), compare: _t("多方比稿"), discuss: _t("讨论") };
const TEAM_STATE: Record<string, { label: string; cls: string; pulse?: boolean }> = {
  running: { label: _t("进行中"), cls: 'st-busy', pulse: true },
  choose: { label: _t("待选方案"), cls: 'st-bad' },
  paused: { label: _t("已暂停"), cls: 'st-idle' },
  done: { label: _t("已完成"), cls: 'st-good' },
  stopped: { label: _t("已停止"), cls: 'st-idle' },
  failed: { label: _t("出错"), cls: 'st-bad' },
};

const DAY_NAMES: Record<number, string> = { 1: _t("周一"), 2: _t("周二"), 3: _t("周三"), 4: _t("周四"), 5: _t("周五"), 6: _t("周六"), 7: _t("周日") };

function threadStatus(t: Thread, isTodayHit: boolean): { label: string; cls: string; pulse?: boolean } {
  if (t.needs && NEED_STATUS[t.needs]) return NEED_STATUS[t.needs];
  if (t.busy) return { label: _t("正在执行"), cls: 'st-busy', pulse: true };
  if (t.runtime !== 'idle') return { label: runtimeLabel(t) || _t("已打开"), cls: 'st-open' };
  if (isTodayHit) return { label: _t("今日活跃"), cls: 'st-today' };
  return { label: _t("已保存"), cls: 'st-idle' };
}

function formatScheduleRule(s: ScheduleEntry): string {
  if (s.kind === 'every') {
    const mins = s.minutes || 0;
    if (mins >= 1440 && mins % 1440 === 0) return _tt`每 ${mins / 1440} 天`;
    if (mins >= 60 && mins % 60 === 0) return _tt`每 ${mins / 60} 小时`;
    return _tt`每隔 ${mins} 分钟`;
  }
  if (s.kind === 'daily') {
    const days = s.days || [];
    let dayLabel = _t("每天");
    if (days.length === 5 && days.join(',') === '1,2,3,4,5') dayLabel = _t("工作日");
    else if (days.length === 2 && days.join(',') === '6,7') dayLabel = _t("周末");
    else if (days.length > 0 && days.length < 7) dayLabel = days.map((d) => DAY_NAMES[d] || String(d)).join('、');
    return `${dayLabel} ${s.time || ''}`.trim();
  }
  return s.at ? _tt`单次 · ${formatExactTime(s.at)}` : _t("单次执行");
}

function formatNextDue(ms?: number, now = Date.now()): string {
  if (!ms || ms <= 0) return _t("未排期");
  const diff = ms - now;
  if (diff <= 0) return _t("即将执行");
  const mins = Math.round(diff / 60000);
  if (mins < 1) return _t("1 分钟内");
  if (mins < 60) return _tt`${mins} 分钟后`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 24) return rem > 0 ? _tt`${hours} 小时 ${rem} 分后` : _tt`${hours} 小时后`;
  return formatExactTime(ms);
}

/** Command-center overview: KPI filters, multi-select batch bar, conversations, collaborations, schedules and chains. */
export function Home({
  device,
  connected,
  model,
  view,
  picked,
  onView,
  onAutoCount,
  onOpen,
  onPick: pickThread,
  onPickMany,
  onClearPicked,
  onBatchAction,
  onMenu,
  onOpenTeam,
  onNew,
  onNewTeam,
  onAddProject,
  onSettings,
  onSeenAll,
  onToast,
  onChanged,
}: Props) {
  const [selectMode, setSelectMode] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const home = useRef<HTMLElement>(null);
  const online = connected && !!device?.online;
  const { schedules, chains, loading: autoLoading, errors, reload: loadAutomations } = useAutomations(device, online);
  const [scheduleModal, setScheduleModal] = useState<{ open: boolean; editing: ScheduleEntry | null }>({
    open: false,
    editing: null,
  });
  const [chainModal, setChainModal] = useState<{ open: boolean; editing: ChainEntry | null }>({
    open: false,
    editing: null,
  });

  const features = device?.features || [];
  const hasWork = features.includes('work');
  const hasChains = features.includes('chains');
  const tools = (device?.tools || []).filter((t) => t !== 'shell');
  const flaggedTeamTools = tools.filter((t) => features.includes(`${t}-team`));
  const chatTools = tools.filter((t) => isChatTool(t, features));
  const canTeam = features.includes('teams') && (flaggedTeamTools.length >= 2 || chatTools.length >= 2);
  const teamCards = device?.team_cards || [];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useLayoutEffect(() => {
    if (home.current) home.current.scrollTop = 0;
  }, [view]);

  const urgent = model.urgent;
  const doneThreads = model.done;
  const attention = model.attention;
  const running = model.running;
  const openThreads = model.open;
  const today = startOfToday(now);
  const todayAll = useMemo(() => model.all.filter((t) => t.at >= today), [model.all, today]);
  const { todayIdleCount, todayIdle, earlier } = useMemo(() => {
    // Pinned history sorts before newer entries, so there is no single date boundary.
    const todayIdle: Thread[] = [];
    const earlier: Thread[] = [];
    let todayIdleCount = 0;
    for (const t of model.saved) {
      if (t.at >= today) {
        todayIdleCount++;
        if (todayIdle.length < 6) todayIdle.push(t);
      } else if (earlier.length < 8) earlier.push(t);
    }
    return { todayIdleCount, todayIdle, earlier };
  }, [model.saved, today]);
  const activeSchedules = useMemo(() => schedules.filter((s) => s.on), [schedules]);
  const activeChains = useMemo(() => chains.filter((c) => c.left > 0), [chains]);
  const runningTeams = useMemo(() => teamCards.filter((t) => t.state === 'running' || t.confirm || t.state === 'choose'), [teamCards]);
  useEffect(() => {
    onAutoCount?.(activeSchedules.length + activeChains.length);
  }, [onAutoCount, activeSchedules, activeChains]);

  const pickedThreads = useMemo(() => model.all.filter((t) => picked[t.key]), [model.all, picked]);
  const pickingActive = selectMode || pickedThreads.length > 0;
  const stoppableCount = useMemo(() => pickedThreads.filter((t) => canStop(t).ok).length, [pickedThreads]);
  const archivableCount = useMemo(() => pickedThreads.filter((t) => canArchive(t).ok).length, [pickedThreads]);
  const endableCount = useMemo(() => pickedThreads.filter((t) => canEnd(t).ok).length, [pickedThreads]);
  const automatableCount = useMemo(() => hasWork || hasChains ? automatableThreads(model.all).length : 0, [model.all, hasWork, hasChains]);

  const visibleThreadsForBatch = useMemo(() => {
    if (view === 'attention') return attention;
    if (view === 'running') return running;
    if (view === 'open') return openThreads;
    if (view === 'today') return todayAll;
    if (view === 'history') return model.all;
    if (view === 'all') return [...urgent, ...running, ...doneThreads, ...openThreads, ...todayIdle, ...earlier];
    return [];
  }, [view, model.all, attention, urgent, running, doneThreads, openThreads, todayAll, todayIdle, earlier]);

  const toggleView = (next: HomeView) => onView(view === next ? 'all' : next);
  const onPick = (t: Thread, range: boolean) => pickThread(t, range, range ? visibleThreadsForBatch.map((item) => item.key) : undefined);

  const exitSelectMode = () => {
    setSelectMode(false);
    onClearPicked();
  };

  const toggleScheduleOn = async (s: ScheduleEntry) => {
    const nextOn = !s.on;
    const item: Record<string, unknown> = {
      id: s.id,
      session: s.session,
      kind: s.kind,
      text: s.text,
      on: nextOn,
    };
    if (s.kind === 'daily') {
      item.time = s.time || '09:30';
      if (s.days && s.days.length > 0 && s.days.length < 7) item.days = s.days;
    } else if (s.kind === 'every') {
      item.minutes = s.minutes || 60;
    } else if (s.kind === 'once') {
      item.at = s.at && s.at > Date.now() ? s.at : Date.now() + 30 * 60 * 1000;
    }
    try {
      await workAction('schedule_set', { item });
      await loadAutomations();
      onToast?.(nextOn ? _t("已启用定时任务") : _t("已暂停定时任务"));
    } catch (err: any) {
      onToast?.(err?.message || _t("更新定时任务失败"), true);
    }
  };

  const removeSchedule = async (s: ScheduleEntry) => {
    if (!window.confirm(_t("删除这个定时任务？"))) return;
    try {
      await workAction('schedule_remove', { schedule: s.id });
      await loadAutomations();
      onToast?.(_t("已删除定时任务"));
    } catch (err: any) {
      onToast?.(err?.message || _t("删除定时任务失败"), true);
    }
  };

  const removeChain = async (c: ChainEntry) => {
    if (!window.confirm(_t("删除这条对话接力规则？"))) return;
    try {
      await workAction('chain_remove', { chain: c.id });
      await loadAutomations();
      onToast?.(_t("已删除对话接力"));
    } catch (err: any) {
      onToast?.(err?.message || _t("删除对话接力失败"), true);
    }
  };

  const toggleTeamRun = async (card: TeamCardEntry, e: MouseEvent) => {
    e.stopPropagation();
    const action = card.state === 'running' ? 'team_stop' : 'team_resume';
    try {
      await workAction(action, { team: card.id });
      onToast?.(action === 'team_stop' ? _t("已暂停协作任务") : _t("已继续协作任务"));
      onChanged?.();
    } catch (err: any) {
      onToast?.(err?.message || _t("操作失败"), true);
    }
  };

  const openSessionThread = (tool: string, session: string) => {
    const found = model.byKey.get(`${tool}:${session}`) || model.all.find((t) => t.session === session);
    if (found) onOpen(found);
    else onToast?.(_t("在当前列表中未找到该对话，可能已被归档"), true);
  };

  const card = (t: Thread) => {
    const meta = toolMeta(t.tool);
    const tier = getRecencyTier(t.at, now);
    const todayHit = tier === 'recent' || tier === 'today';
    const status = threadStatus(t, todayHit);
    const place = runtimeLabel(t);
    const exact = formatExactTime(t.at);
    const isPicked = !!picked[t.key];
    const accentCls = t.needs ? `acc-${t.needs}` : '';

    return (
      <div
        key={t.key}
        role="button"
        tabIndex={0}
        class={`home-card ${accentCls}${isPicked ? ' is-picked' : ''}${pickingActive ? ' is-selecting' : ''}`}
        onClick={(e) => {
          if (pickingActive || e.ctrlKey || e.metaKey || e.shiftKey) onPick(t, e.shiftKey);
          else onOpen(t);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || e.isComposing) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (pickingActive || e.ctrlKey || e.metaKey || e.shiftKey) onPick(t, e.shiftKey);
            else onOpen(t);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(t, e);
        }}
      >
        <div class="hc-head">
          <button
            type="button"
            class={`hc-check${isPicked ? ' on' : ''}`}
            aria-label={isPicked ? _t("取消选择") : _t("选择对话")}
            aria-pressed={isPicked}
            onClick={(e) => {
              e.stopPropagation();
              onPick(t, (e as MouseEvent).shiftKey);
            }}
          >
            {isPicked ? '✓' : ''}
          </button>
          <span class="tool-mark hc-mark" style={toolBadgeStyle(t.tool)} title={meta.label}>
            {meta.mono}
          </span>
          <span class="hc-title" title={t.title}>
            {t.title}
          </span>
          <span class={`hc-status ${status.cls}${status.pulse ? ' is-pulse' : ''}`}>
            <span class="hc-dot" aria-hidden="true" />
            {status.label}
          </span>
        </div>

        <p class={`hc-body${t.preview ? '' : ' is-empty'}`}>
          {t.preview || (t.runtime === 'idle' ? _tt`在 ${t.project || meta.short} 中继续这段对话` : `${meta.label} · ${place || _t("进行中")}`)}
        </p>

        <div class="hc-foot">
          <span class="hc-where" title={t.folder || t.project}>
            <span class="hc-proj">{t.project || t.folder.split(/[\\/]/).pop() || _t("未归项目")}</span>
            {place && <span class="hc-sep">·</span>}
            {place && <span>{place}</span>}
            {t.branch && <span class="hc-branch">{t.branch}</span>}
          </span>
          <span class={`hc-time is-${tier}`} title={exact || undefined}>
            {formatRelativeTime(t.at, now)}
          </span>
        </div>
      </div>
    );
  };

  const compactRow = (t: Thread) => {
    const meta = toolMeta(t.tool);
    const exact = formatExactTime(t.at);
    const isPicked = !!picked[t.key];
    return (
      <div
        key={t.key}
        role="button"
        tabIndex={0}
        class={`home-list-row${isPicked ? ' is-picked' : ''}${pickingActive ? ' is-selecting' : ''}`}
        onClick={(e) => {
          if (pickingActive || e.ctrlKey || e.metaKey || e.shiftKey) onPick(t, e.shiftKey);
          else onOpen(t);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || e.isComposing) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (pickingActive || e.ctrlKey || e.metaKey || e.shiftKey) onPick(t, e.shiftKey);
            else onOpen(t);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu(t, e);
        }}
      >
        <button
          type="button"
          class={`hc-check${isPicked ? ' on' : ''}`}
          aria-label={isPicked ? _t("取消选择") : _t("选择对话")}
          aria-pressed={isPicked}
          onClick={(e) => {
            e.stopPropagation();
            onPick(t, (e as MouseEvent).shiftKey);
          }}
        >
          {isPicked ? '✓' : ''}
        </button>
        <span class="tool-mark" style={toolBadgeStyle(t.tool)} title={meta.label}>
          {meta.mono}
        </span>
        <span class="hl-main">
          <span class="hl-title">{t.title}</span>
          {t.preview && <span class="hl-preview">{t.preview}</span>}
        </span>
        <span class="hl-proj">{t.project || t.folder.split(/[\\/]/).pop() || ''}</span>
        <span class="hl-time" title={exact || undefined}>
          {formatRelativeTime(t.at, now)}
        </span>
      </div>
    );
  };

  const teamCard = (c: TeamCardEntry) => {
    const st = c.confirm
      ? { label: _t("等你确认"), cls: 'st-bad', pulse: false }
      : TEAM_STATE[c.state] || { label: c.state, cls: 'st-idle', pulse: false };
    const toolsList = c.tools && c.tools.length > 0 ? c.tools : (c.roster || []).map((r) => r.tool);
    return (
      <div
        key={c.id}
        role="button"
        tabIndex={0}
        class={`auto-card team-card${c.confirm || c.state === 'failed' ? ' acc-confirm' : ''}`}
        onClick={() => onOpenTeam(c)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || e.isComposing) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenTeam(c);
          }
        }}
      >
        <div class="hc-head">
          <span class="tool-mark team-mark hc-mark">{_t("协")}</span>
          <span class="hc-title" title={c.goal}>
            {c.goal || _t("协作任务")}
          </span>
          <span class={`hc-status ${st.cls}${st.pulse ? ' is-pulse' : ''}`}>
            <span class="hc-dot" aria-hidden="true" />
            {st.label}
          </span>
        </div>

        <p class={`hc-body${c.note ? '' : ' is-empty'}`}>
          {c.note || `${TEAM_MODE[c.mode] || _t("协作")}${c.rounds ? _tt` · 第 ${c.round || 1}/${c.rounds} 轮` : ''}`}
        </p>

        <div class="hc-foot">
          <span class="hc-where">
            <span class="hc-proj">{c.dir || _t("未指定项目")}</span>
            <span class="hc-sep">·</span>
            <span>{TEAM_MODE[c.mode] || c.mode}</span>
            {toolsList.length > 0 && (
              <span class="team-tools-inline">
                {toolsList.slice(0, 4).map((t, i) => (
                  <span key={`${t}:${i}`} class="tool-mark tiny" style={toolBadgeStyle(t)} title={toolLabel(t)}>
                    {toolMeta(t).mono}
                  </span>
                ))}
              </span>
            )}
          </span>
          <span class="auto-card-acts">
            {(c.state === 'running' || c.state === 'paused') && (
              <button
                type="button"
                class="link-btn"
                disabled={!online}
                onClick={(e) => toggleTeamRun(c, e as unknown as MouseEvent)}
              >
                {c.state === 'running' ? _t("暂停") : _t("继续")}
              </button>
            )}
            <span class="hc-time">{c.updated ? formatRelativeTime(c.updated, now) : ''}</span>
          </span>
        </div>
      </div>
    );
  };

  const scheduleCard = (s: ScheduleEntry) => {
    const meta = toolMeta(s.tool);
    return (
      <div key={s.id} class={`auto-card${s.on ? '' : ' is-muted'}`}>
        <div class="hc-head">
          <span class="tool-mark hc-mark" style={toolBadgeStyle(s.tool)} title={meta.label}>
            {meta.mono}
          </span>
          <span class="hc-title" title={s.title || s.session}>
            {s.title || _tt`${toolLabel(s.tool)} 对话`}
          </span>
          <span class={`hc-status ${s.on ? 'st-open' : 'st-idle'}`}>
            <span class="hc-dot" aria-hidden="true" />
            {!online ? _t("待同步") : s.on ? formatNextDue(s.next, now) : _t("已停用")}
          </span>
        </div>

        <p class="hc-body" title={s.text}>
          {s.text}
        </p>

        <div class="hc-foot">
          <span class="hc-where">
            <span class="hc-proj">{formatScheduleRule(s)}</span>
            {s.runs ? (
              <>
                <span class="hc-sep">·</span>
                <span>{_t("已执行")}{' '}{s.runs} {_t("次")}</span>
              </>
            ) : null}
            {s.last ? (
              <>
                <span class="hc-sep">·</span>
                <span class={s.last.ok ? 'auto-ok' : 'auto-bad'}>
                  {s.last.ok ? _t("上次成功") : s.last.note || _t("上次失败")}
                </span>
              </>
            ) : null}
          </span>
          <span class="auto-card-acts">
            <button type="button" class="link-btn" onClick={() => openSessionThread(s.tool, s.session)}>
              {_t("打开对话")}</button>
            <button type="button" class="link-btn" disabled={!online} onClick={() => toggleScheduleOn(s)}>
              {s.on ? _t("停用") : _t("启用")}
            </button>
            <button type="button" class="link-btn" disabled={!online} onClick={() => setScheduleModal({ open: true, editing: s })}>
              {_t("编辑")}</button>
            <button type="button" class="link-btn danger-link" disabled={!online} onClick={() => removeSchedule(s)}>
              {_t("删除")}</button>
          </span>
        </div>
      </div>
    );
  };

  const chainCard = (c: ChainEntry) => {
    const active = c.left > 0;
    return (
      <div key={c.id} class={`auto-card${active ? '' : ' is-muted'}`}>
        <div class="hc-head">
          <span class="tool-mark tiny" style={toolBadgeStyle(c.from_tool)} title={toolLabel(c.from_tool)}>
            {toolMeta(c.from_tool).mono}
          </span>
          <span class="hc-title chain-flow" title={`${c.from_title || c.from} → ${c.to_title || c.to}`}>
            {c.from_title || _t("起点对话")} <span class="chain-arrow">→</span> {c.to_title || _t("目标对话")}
          </span>
          <span class={`hc-status ${active ? 'st-open' : 'st-idle'}`}>
            <span class="hc-dot" aria-hidden="true" />
            {active ? _tt`剩 ${c.left}/${c.rounds} 轮` : _t("已完成")}
          </span>
        </div>

        <p class="hc-body" title={c.text}>
          {c.text}
        </p>

        <div class="hc-foot">
          <span class="hc-where">
            <span class="hc-proj">
              {toolLabel(c.from_tool)} → {toolLabel(c.to_tool)}
            </span>
            {c.runs ? (
              <>
                <span class="hc-sep">·</span>
                <span>{_t("已触发")}{' '}{c.runs} {_t("次")}</span>
              </>
            ) : null}
            {c.last ? (
              <>
                <span class="hc-sep">·</span>
                <span class={c.last.ok ? 'auto-ok' : 'auto-bad'}>
                  {c.last.ok ? _t("上次成功") : c.last.note || _t("上次失败")}
                </span>
              </>
            ) : null}
          </span>
          <span class="auto-card-acts">
            <button type="button" class="link-btn" onClick={() => openSessionThread(c.from_tool, c.from)}>
              {_t("看起点")}</button>
            <button type="button" class="link-btn" disabled={!online} onClick={() => setChainModal({ open: true, editing: c })}>
              {_t("编辑")}</button>
            <button type="button" class="link-btn danger-link" disabled={!online} onClick={() => removeChain(c)}>
              {_t("删除")}</button>
          </span>
        </div>
      </div>
    );
  };

  const tasks = view === 'teams' || view === 'schedules' || view === 'chains';
  const empty = online && !tasks && !autoLoading && !errors.length && !model.all.length && !teamCards.length && !schedules.length && !chains.length;
  const filters: { view: HomeView; label: string; count: number; tone: string }[] = [
    { view: 'all', label: _t("总览"), count: model.all.length, tone: '' },
    { view: 'open', label: _t("已打开"), count: openThreads.length, tone: 'open' },
    { view: 'running', label: _t("运行中"), count: running.length, tone: 'busy' },
    { view: 'attention', label: _t("待处理"), count: attention.length, tone: urgent.length ? 'bad' : 'done' },
    { view: 'today', label: _t("今日活跃"), count: todayAll.length, tone: 'accent' },
  ];
  const nextThread = urgent[0] || doneThreads[0] || running[0] || openThreads[0] || todayIdle[0] || earlier[0];
  const hasTeams = canTeam || teamCards.length > 0;
  const hasTasks = hasTeams || hasWork || hasChains;
  const nextSchedule = activeSchedules.reduce((next, s) => s.next && (!next || s.next < next) ? s.next : next, 0);
  const status = (label: string, count: number) => !online ? _t("待同步") : errors.includes(label) ? _t("读取失败") : autoLoading && !count ? _t("读取中…") : count;

  const scheduleSection = hasWork ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{_t("定时提问任务")}</h2>
                  <span class="sec-count">{status('定时任务', schedules.length)}</span>
                  <button
                    type="button"
                    class="link-btn sec-act"
                    disabled={!online || autoLoading}
                    onClick={() => loadAutomations()}
                  >
                    {autoLoading ? _t("刷新中…") : _t("刷新")}
                  </button>
                  <button
                    type="button"
                    class="btn primary small"
                    disabled={!online || automatableCount === 0}
                    onClick={() => setScheduleModal({ open: true, editing: null })}
                  >
                    {_t("新建定时")}</button>
                </div>
                {schedules.length > 0 ? (
                  <PagedGrid key="schedules" className="auto-grid" items={schedules} render={scheduleCard} />
                ) : !online || errors.includes('定时任务') || autoLoading ? null : (
                  <div class="home-empty-card">
                    <span>{_t("还没有定时任务，可按天、按星期、固定间隔或单次定时向对话发消息。")}</span>
                    <button
                      type="button"
                      class="link-btn"
                      disabled={automatableCount === 0}
                      onClick={() => setScheduleModal({ open: true, editing: null })}
                    >
                      {_t("新建第一个定时任务")}</button>
                  </div>
                )}
              </section>
  ) : null;
  const chainSection = hasChains ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{_t("对话接力规则")}</h2>
                  <span class="sec-count">{status('对话接力', chains.length)}</span>
                  <button
                    type="button"
                    class="link-btn sec-act"
                    disabled={!online || autoLoading}
                    onClick={() => loadAutomations()}
                  >
                    {autoLoading ? _t("刷新中…") : _t("刷新")}
                  </button>
                  <button
                    type="button"
                    class="btn primary small"
                    disabled={!online || automatableCount < 2}
                    onClick={() => setChainModal({ open: true, editing: null })}
                  >
                    {_t("新建接力")}</button>
                </div>
                {chains.length > 0 ? (
                  <PagedGrid key="chains" className="auto-grid" items={chains} render={chainCard} />
                ) : !online || errors.includes('对话接力') || autoLoading ? null : (
                  <div class="home-empty-card">
                    <span>{_t("还没有对话接力，可设置某段对话完成一轮后自动把回复交给另一段对话继续处理。")}</span>
                    <button
                      type="button"
                      class="link-btn"
                      disabled={automatableCount < 2}
                      onClick={() => setChainModal({ open: true, editing: null })}
                    >
                      {_t("新建第一条接力")}</button>
                  </div>
                )}
              </section>
  ) : null;

  if (!device) return <div class="boot" role="status">{_t("正在读取对话…")}</div>;

  return (
    <main ref={home} class="home" data-console-idle={pickingActive ? 'keep' : undefined}>
      <div class="home-inner">
        {empty ? (
          <div class="welcome">
            <img class="brand-mark big" src="../apple-touch-icon.png" alt="" />
            <h1>{_t("欢迎使用 Pocket Agents")}</h1>
            <p>{_t("在一个工作台里集中管理电脑上的 AI 编程对话、多 AI 协作与定时任务，手机扫码也能随时查看和接管。")}</p>
            <div class="welcome-steps">
              <div class="welcome-step">
                <span class="step-num">1</span>
                <strong>{_t("添加项目文件夹")}</strong>
                <span>{_t("选择你平时写代码的目录，左侧会自动归类它的全部对话与改动。")}</span>
              </div>
              <div class="welcome-step">
                <span class="step-num">2</span>
                <strong>{_t("发起对话或协作")}</strong>
                <span>{_t("支持 Claude Code、Codex 等工具，可随时切换模型或让多个 AI 分工写审。")}</span>
              </div>
              <div class="welcome-step">
                <span class="step-num">3</span>
                <strong>{_t("手机端随时跟进")}</strong>
                <span>{_t("离开电脑后在手机上查看进度、批准权限或直接补充下一句要求。")}</span>
              </div>
            </div>
            <div class="row-btns center">
              <button type="button" class="btn primary" onClick={() => onNew()} disabled={!(device?.workspaces || []).length}>
                {_t("新建对话")}</button>
              <button type="button" class="btn quiet" onClick={onAddProject}>
                {_t("添加项目文件夹")}</button>
              {onSettings && (
                <button type="button" class="btn quiet" onClick={onSettings}>
                  {_t("手机扫码连接")}</button>
              )}
            </div>
          </div>
        ) : (
          <>
            <header class="home-head">
              <div class="home-head-text">
                <h1>
                  {view === 'teams'
                    ? _t("多 AI 协作")
                    : view === 'schedules' || view === 'chains'
                      ? _t("定时与接力")
                      : _t("工作台")}
                </h1>
                <p class="home-sub">
                  {model.projects.length} {_t("个项目 ·")}{' '}
                  <button type="button" class="browse-all" onClick={() => onView('history')}>
                    {_t("全部对话 (")}{model.all.length}) <span aria-hidden="true">›</span>
                  </button>
                </p>
              </div>
              {!tasks && (
                <div class="home-head-acts">
                  <button
                    type="button"
                    class={`btn quiet small${pickingActive ? ' is-on' : ''}`}
                    onClick={() => (pickingActive ? exitSelectMode() : setSelectMode(true))}
                  >
                    {pickingActive ? _t("退出多选") : _t("多选")}
                  </button>
                  <button type="button" class="btn quiet small" onClick={onAddProject}>{_t("添加项目")}</button>
                  <button type="button" class="btn primary" onClick={() => onNew()}>{_t("新建对话")}</button>
                </div>
              )}
            </header>

            {!tasks && (
              <div class="home-kpi-strip" role="group" aria-label={_t("总览筛选")}>
                {filters.map((item) => (
                  <button
                    key={item.view}
                    type="button"
                    aria-pressed={view === item.view}
                    class={`kpi-cell${item.count && item.tone ? ` has-${item.tone}` : ''}${view === item.view ? ' is-on' : ''}`}
                    onClick={() => toggleView(item.view)}
                  >
                    <span class="kpi-label">
                      {item.label}
                    </span>
                    <strong class="kpi-val">{item.count}</strong>
                  </button>
                ))}
              </div>
            )}


            {!online ? (
              <div class="home-offline" role="status">
                {connected ? _t("电脑已离线") : _t("正在重新连接电脑")}{_t("，连接恢复后将自动更新对话和任务。")}</div>
            ) : errors.length > 0 && (
              <div class="home-error" role="alert">
                <span>{errors.join('、')}{_t("读取失败")}{(errors.includes('定时任务') && schedules.length) || (errors.includes('对话接力') && chains.length) ? _t("，显示上次读取的内容") : ''}</span>
                <button type="button" class="link-btn" disabled={autoLoading || !device.online} onClick={loadAutomations}>
                  {autoLoading ? _t("正在重试…") : _t("重试")}
                </button>
              </div>
            )}

            {view === 'all' && nextThread && !pickingActive && (
              <button type="button" class="resume-thread" onClick={() => onOpen(nextThread)}>
                <span class="resume-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 6l6 6-6 6M13 18h6" />
                  </svg>
                </span>
                <span class="resume-info">
                  <span>{nextThread.needs === 'confirm' ? _t("等待你确认") : nextThread.needs === 'failed' ? _t("查看错误") : nextThread.needs === 'done' ? _t("查看回复") : nextThread.busy ? _t("查看进度") : _t("继续对话")} · {toolLabel(nextThread.tool)}{nextThread.project && ` / ${nextThread.project}`}</span>
                  <strong>{nextThread.title}</strong>
                </span>
                <span class="resume-go">{_t("打开")}{' '}<span aria-hidden="true">→</span></span>
              </button>
            )}

            {!tasks && pickingActive && (
              <div class="home-batch-bar" role="region" aria-label={_t("批量操作")}>
                <span class="batch-count">{_t("已选")}{' '}{pickedThreads.length} {_t("个对话")}</span>
                {visibleThreadsForBatch.length > 0 && (
                  <button
                    type="button"
                    class="link-btn"
                    onClick={() => {
                      const allSelected = visibleThreadsForBatch.every((t) => picked[t.key]);
                      if (allSelected) onClearPicked();
                      else onPickMany(visibleThreadsForBatch.map((t) => t.key));
                    }}
                  >
                    {visibleThreadsForBatch.every((t) => picked[t.key]) ? _t("取消全选") : _tt`全选当前 (${visibleThreadsForBatch.length})`}
                  </button>
                )}
                <span class="grow" />
                <button
                  type="button"
                  class="btn quiet small"
                  disabled={stoppableCount === 0}
                  onClick={() => onBatchAction('stop', pickedThreads)}
                >
                  {_t("停止")}{stoppableCount > 0 ? ` (${stoppableCount})` : ''}
                </button>
                <button
                  type="button"
                  class="btn quiet small"
                  disabled={pickedThreads.length === 0}
                  onClick={() => onBatchAction('read', pickedThreads)}
                >
                  {_t("标为已读")}</button>
                <button
                  type="button"
                  class="btn quiet small"
                  disabled={archivableCount === 0}
                  onClick={() => onBatchAction('archive', pickedThreads)}
                >
                  {_t("归档")}{archivableCount > 0 ? ` (${archivableCount})` : ''}
                </button>
                <button
                  type="button"
                  class="btn quiet small is-danger"
                  disabled={endableCount === 0}
                  onClick={() => onBatchAction('end', pickedThreads)}
                >
                  {_t("结束")}{endableCount > 0 ? ` (${endableCount})` : ''}
                </button>
                <button type="button" class="link-btn" onClick={exitSelectMode}>
                  {_t("完成")}</button>
              </div>
            )}

            {view === 'teams' ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{_t("多 AI 协作任务")}</h2>
                  <span class="sec-count">{teamCards.length}</span>
                  {canTeam && (
                    <button type="button" class="btn primary small sec-act" disabled={!online} onClick={() => onNewTeam()}>
                      {_t("发起协作")}</button>
                  )}
                </div>
                {teamCards.length > 0 ? (
                  <PagedGrid key="teamCards" className="auto-grid" items={teamCards} render={teamCard} />
                ) : (
                  <div class="home-empty-card">
                    <span>{_t("还没有多 AI 协作任务，可让多个工具分工、写审或比稿完成同一目标。")}</span>
                    {canTeam && (
                      <button type="button" class="link-btn" disabled={!online} onClick={() => onNewTeam()}>
                        {_t("立即发起协作")}</button>
                    )}
                  </div>
                )}
              </section>
            ) : (view === 'schedules' || view === 'chains') ? (
              <>
                {hasWork ? scheduleSection : null}
                {hasChains ? chainSection : null}
              </>
            ) : view === 'attention' ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{_t("需要你处理")}</h2>
                  <span class="sec-count">{attention.length}</span>
                  {onSeenAll && attention.some((t) => t.needs === 'done' || t.needs === 'failed') && (
                    <button type="button" class="link-btn sec-act" onClick={onSeenAll}>
                      {_t("全部已读")}</button>
                  )}
                </div>
                {attention.length ? (
                  <PagedGrid key="attention" items={attention} render={card} />
                ) : (
                  <div class="home-empty-card">{_t("当前没有等待确认或未读的对话。")}</div>
                )}
              </section>
            ) : view === 'running' ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{_t("正在运行")}</h2>
                  <span class="sec-count is-busy">{running.length}</span>
                </div>
                {running.length ? (
                  <PagedGrid key="running" items={running} render={card} />
                ) : (
                  <div class="home-empty-card">
                    <span>{_t("当前没有正在执行的对话。")}</span>
                    {openThreads.length > 0 ? (
                      <button type="button" class="link-btn" onClick={() => onView('open')}>
                        {_t("查看已打开的对话 (")}{openThreads.length})
                      </button>
                    ) : (
                      <button type="button" class="link-btn" onClick={() => onNew()}>
                        {_t("新建一段对话")}</button>
                    )}
                  </div>
                )}
              </section>
            ) : view === 'open' ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{_t("已打开（等待消息）")}</h2>
                  <span class="sec-count">{openThreads.length}</span>
                </div>
                {openThreads.length ? (
                  <PagedGrid key="openThreads" items={openThreads} render={card} />
                ) : (
                  <div class="home-empty-card">
                    <span>{_t("当前没有已打开的空闲对话。")}</span>
                    <button type="button" class="link-btn" onClick={() => onNew()}>
                      {_t("新建一段对话")}</button>
                  </div>
                )}
              </section>
            ) : view === 'today' || view === 'history' ? (
              <section class="home-sec">
                <div class="home-sec-head">
                  <h2>{view === 'history' ? _t("全部对话") : _t("今日活跃")}</h2>
                  <span class="sec-count">{visibleThreadsForBatch.length}</span>
                  <button type="button" class="link-btn sec-act" onClick={() => onView('all')}>{_t("返回总览")}</button>
                </div>
                {visibleThreadsForBatch.length ? (
                  <PagedGrid key={view} items={visibleThreadsForBatch} render={card} />
                ) : (
                  <div class="home-empty-card">{view === 'history' ? _t("还没有保存的对话。") : _t("今天还没有更新过的对话。")}</div>
                )}
              </section>
            ) : (
              <>
                {urgent.length > 0 && (
                  <section class="home-sec">
                    <div class="home-sec-head">
                      <h2>{_t("需要你处理")}</h2>
                      <span class="sec-count is-bad">{urgent.length}</span>
                      {onSeenAll && urgent.some((t) => t.needs === 'failed') && (
                        <button type="button" class="link-btn sec-act" onClick={onSeenAll}>
                          {_t("全部已读")}</button>
                      )}
                    </div>
                    <PagedGrid key="urgent" items={urgent} render={card} />
                  </section>
                )}

                {running.length > 0 && (
                  <section class="home-sec">
                    <div class="home-sec-head">
                      <h2>{_t("正在运行")}</h2>
                      <span class="sec-count is-busy">{running.length}</span>
                    </div>
                    <PagedGrid key="running" items={running} render={card} />
                  </section>
                )}

                {doneThreads.length > 0 && (
                  <section class="home-sec">
                    <div class="home-sec-head">
                      <h2>{_t("刚完成")}</h2>
                      <span class="sec-count is-done">{doneThreads.length}</span>
                      {onSeenAll && (
                        <button type="button" class="link-btn sec-act" onClick={onSeenAll}>
                          {_t("全部已读")}</button>
                      )}
                    </div>
                    <PagedGrid key="doneThreads" items={doneThreads} render={card} />
                  </section>
                )}

                {openThreads.length > 0 && (
                  <section class="home-sec">
                    <div class="home-sec-head">
                      <h2>{_t("已打开")}</h2>
                      <span class="sec-count is-open">{openThreads.length}</span>
                    </div>
                    <PagedGrid key="openThreads" items={openThreads} render={card} />
                  </section>
                )}

                {todayIdle.length > 0 && (
                  <section class="home-sec">
                    <div class="home-sec-head">
                      <h2>{_t("今日对话")}</h2>
                      <span class="sec-count">{todayIdleCount}</span>
                      {todayIdleCount > todayIdle.length && <button type="button" class="link-btn sec-act" onClick={() => onView('today')}>{_t("查看今日全部")}</button>}
                    </div>
                    <div class="home-grid">{todayIdle.map(card)}</div>
                  </section>
                )}

                {earlier.length > 0 && (
                  <section class="home-sec">
                    <div class="home-sec-head">
                      <h2>{_t("最近记录")}</h2>
                      <span class="sec-count">{earlier.length}</span>
                    </div>
                    <div class="home-list-card">{earlier.map(compactRow)}</div>
                  </section>
                )}
                {hasTasks && (
                  <section class="home-sec">
                    <div class="home-sec-head"><h2>{_t("协作与自动化")}</h2></div>
                    <div class="home-hub home-task-bar">
                      {hasTeams && (
                        <div class="hub-tile">
                          <button type="button" class="hub-name" onClick={() => onView('teams')}>{_t("多 AI 协作")}</button>
                          <span class="hub-num">{teamCards.length}</span>
                          <p class="hub-desc">{runningTeams.length ? _tt`${runningTeams.length} 个进行中或待确认` : _t("分工、写审与比稿")}</p>
                        </div>
                      )}
                      {hasWork && (
                        <div class="hub-tile">
                          <button type="button" class="hub-name" onClick={() => onView('schedules')}>{_t("定时任务")}</button>
                          <span class="hub-num">{status('定时任务', activeSchedules.length)}</span>
                          <p class="hub-desc">{online && activeSchedules.length ? _tt`下次${formatNextDue(nextSchedule, now)}` : _t("按计划自动提问")}</p>
                        </div>
                      )}
                      {hasChains && (
                        <div class="hub-tile">
                          <button type="button" class="hub-name" onClick={() => onView('chains')}>{_t("对话接力")}</button>
                          <span class="hub-num">{status('对话接力', activeChains.length)}</span>
                          <p class="hub-desc">{activeChains.length ? _tt`${activeChains.length} 条接力等待触发` : _t("将回复转交给下一段对话")}</p>
                        </div>
                      )}
                    </div>
                    {runningTeams.length > 0 && <div class="auto-grid">{runningTeams.slice(0, 2).map(teamCard)}</div>}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>

      {scheduleModal.open && (
        <ScheduleDialog
          threads={model.all}
          features={features}
          editing={scheduleModal.editing}
          onClose={() => setScheduleModal({ open: false, editing: null })}
          onSaved={() => {
            setScheduleModal({ open: false, editing: null });
            loadAutomations();
            onToast?.(_t("定时任务已保存"));
          }}
        />
      )}

      {chainModal.open && (
        <ChainDialog
          threads={model.all}
          editing={chainModal.editing}
          onClose={() => setChainModal({ open: false, editing: null })}
          onSaved={() => {
            setChainModal({ open: false, editing: null });
            loadAutomations();
            onToast?.(_t("对话接力已保存"));
          }}
        />
      )}
    </main>
  );
}
