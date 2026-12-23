import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AgentAttentionState } from '@remote-ai/contracts';
import { formatExactTime, formatRelativeTime, getRecencyTier, startOfToday } from '../runtime/time';
import { SearchResults } from './SearchResults';
import { PagedGrid } from './PagedGrid';
import {
  canArchive,
  canEnd,
  canStop,
  isChatTool,
  isOpenIdleThread,
  runtimeLabel,
  type ProjectGroup,
  type Thread,
  type ThreadModel,
} from '../runtime/threads';
import { toolBadgeStyle, toolMeta, type DeviceInfo, type TeamCardEntry } from '../runtime/types';
import { consoleWorkingGrace, useOrderHeldWhileEngaged } from '../runtime/uiPrimitives';
import { _t, _tt } from '../runtime/i18n';

function toAttentionState(t: Thread): AgentAttentionState {
  if (t.needs === 'confirm') return 'permission';
  if (t.needs === 'failed') return 'failed';
  if (t.busy) return 'working';
  if (t.needs === 'done') return 'done';
  if (t.runtime !== 'idle') return 'idle';
  return 'idle';
}

export type SideGroupMode = 'project' | 'status';
export type SideNavSection = 'overview' | 'board' | 'teams' | 'automations' | '';

interface Props {
  device: DeviceInfo | null;
  model: ThreadModel;
  selectedKey: string;
  teamOpen: string;
  activeNav: SideNavSection;
  autoCount: number;
  groupMode: SideGroupMode;
  selectMode: boolean;
  picked: Record<string, boolean>;
  connected: boolean;
  route: string;
  onGroupMode: (mode: SideGroupMode) => void;
  onSelectMode: (on: boolean) => void;
  onOpen: (t: Thread) => void;
  onPick: (t: Thread, range: boolean, order?: string[]) => void;
  onPickMany: (keys: string[], mode?: 'replace' | 'add' | 'remove') => void;
  onClearPicked: () => void;
  onQuickEnd: (t: Thread) => void;
  onRequestBatchEnd: (threads: Thread[], title?: string) => void;
  onBatchAction: (action: 'stop' | 'read' | 'archive' | 'end', threads: Thread[]) => void;
  onThreadMenu: (t: Thread, e: MouseEvent) => void;
  onProjectMenu: (name: string, e: MouseEvent) => void;
  onOpenTeam: (card: TeamCardEntry) => void;
  onNew: (dir?: string) => void;
  onNewTeam: (dir?: string) => void;
  onAddProject: () => void;
  onSeenAll: () => void;
  onSettings: () => void;
  onHome: () => void;
  onOpenBoard: () => void;
  onOpenTeams: () => void;
  onOpenAutomations: () => void;
  onPalette: () => void;
  onToggleSide: () => void;
}

const HISTORY_SHOWN = 3;
const STATUS_HISTORY_SHOWN = 8;

export function Sidebar(p: Props) {
  const [query, setQuery] = useState('');
  const [folded, setFolded] = useState<Record<string, boolean>>(() => loadMap(FOLD_KEY));
  const [statusFolded, setStatusFolded] = useState<Record<string, boolean>>(() => loadMap(STATUS_FOLD_KEY));
  const [more, setMore] = useState<Record<string, boolean>>({});
  const [moreStatusSaved, setMoreStatusSaved] = useState(false);
  const [listEngaged, setListEngaged] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const features = p.device?.features || [];
  const hasWork = features.includes('work');
  const hasChains = features.includes('chains');
  const tools = (p.device?.tools || []).filter((t) => t !== 'shell');
  const flaggedTeamTools = tools.filter((t) => features.includes(`${t}-team`));
  const chatTools = tools.filter((t) => isChatTool(t, features));
  const canTeam = features.includes('teams') && (flaggedTeamTools.length >= 2 || chatTools.length >= 2);
  const teamCards = p.device?.team_cards || [];
  const activeTeamCount = useMemo(
    () => teamCards.filter((c) => c.state === 'running' || c.confirm || c.state === 'choose').length,
    [teamCards],
  );

  const today = startOfToday(now);
  const runningTotal = p.model.running.length;
  const openTotal = p.model.all.filter(isOpenIdleThread).length;
  const q = query.trim().toLowerCase();
  const found = useMemo(() => {
    if (!q) return null;
    return p.model.search(q);
  }, [p.model, q]);

  const isProjectFolded = (name: string) => !!folded[name];

  const toggleFold = (name: string) => {
    setFolded((prev) => {
      const next = { ...prev, [name]: !prev[name] };
      saveMap(FOLD_KEY, next);
      return next;
    });
  };

  const toggleStatusFold = (key: string) => {
    setStatusFolded((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveMap(STATUS_FOLD_KEY, next);
      return next;
    });
  };

  const isIdleEndable = (t: Thread) => !t.busy && t.needs !== 'confirm';

  const pickedList = useMemo(() => p.model.all.filter((t) => p.picked[t.key]), [p.model.all, p.picked]);
  const pickingActive = p.selectMode || pickedList.length > 0;
  const pickedStoppable = useMemo(() => pickedList.filter((t) => canStop(t).ok).length, [pickedList]);
  const pickedArchivable = useMemo(() => pickedList.filter((t) => canArchive(t).ok).length, [pickedList]);
  const pickedEndable = useMemo(() => pickedList.filter((t) => canEnd(t).ok).length, [pickedList]);

  const allEndable = useMemo(() => p.model.all.filter((t) => t.runtime !== 'idle' && canEnd(t).ok), [p.model.all]);
  const scopedThreads = useMemo(() => found ?? p.model.all, [found, p.model.all]);
  const scopedEndable = useMemo(
    () => scopedThreads === p.model.all || !allEndable.length ? allEndable : scopedThreads.filter((t) => canEnd(t).ok),
    [scopedThreads, p.model.all, allEndable],
  );
  const scopedIdleEndable = useMemo(() => scopedEndable.filter(isIdleEndable), [scopedEndable]);
  const scopedActiveEndable = useMemo(() => scopedEndable.filter((t) => !isIdleEndable(t)), [scopedEndable]);

  const showLiveBar = !pickingActive && allEndable.length >= 2;

  const { urgent, done: doneThreads } = p.model;
  const groups: Thread[][] = [];
  const selectionOrder = () => {
    if (found) return found.map((item) => item.key);
    return groups.flatMap((items) => items.map((t) => t.key));
  };

  const exitSelectMode = () => {
    p.onClearPicked();
    p.onSelectMode(false);
  };

  const toggleGroupPicked = (items: Thread[]) => {
    if (items.length === 0) return;
    const allOn = items.every((t) => p.picked[t.key]);
    p.onPickMany(
      items.map((t) => t.key),
      allOn ? 'remove' : 'add',
    );
  };

  const groupCheck = (items: Thread[], label: string) => {
    if (!pickingActive || items.length === 0) return null;
    const count = items.filter((t) => p.picked[t.key]).length;
    const allOn = count === items.length;
    const partial = count > 0 && count < items.length;
    return (
      <button
        type="button"
        class={`grp-check${allOn ? ' on' : partial ? ' partial' : ''}`}
        aria-label={allOn ? _tt`取消全选${label}` : _tt`全选${label}（${items.length} 个）`}
        aria-pressed={allOn}
        title={allOn ? _tt`取消全选 ${label}` : _tt`全选 ${label}（${items.length} 个）`}
        onClick={(e) => {
          e.stopPropagation();
          toggleGroupPicked(items);
        }}
      >
        {allOn ? '✓' : partial ? '−' : ''}
      </button>
    );
  };

  const row = (t: Thread, opts: { withPreview?: boolean; showProject?: boolean } = {}) => {
    const { withPreview = false, showProject = false } = opts;
    const meta = toolMeta(t.tool);
    const active = p.selectedKey === t.key;
    const picked = !!p.picked[t.key];
    const state = t.needs || (t.busy ? 'busy' : t.runtime !== 'idle' ? 'open' : 'idle');
    const tier = getRecencyTier(t.at, now);
    const todayHit = tier === 'recent' || tier === 'today';
    const exact = formatExactTime(t.at);
    const place = runtimeLabel(t);
    const projLabel = t.project || t.folder.split(/[\\/]/).pop() || '';
    const statusWord = t.needs
      ? NEED_WORD[t.needs]
      : t.busy
        ? _t("运行中")
        : t.runtime !== 'idle'
          ? _tt`已打开${place ? ` · ${place}` : ''}`
          : '';
    const showSub =
      withPreview ||
      showProject ||
      Boolean(t.needs) ||
      t.busy ||
      t.runtime !== 'idle';
    const canQuickEnd = !pickingActive && canEnd(t).ok;

    return (
      <div
        key={t.key}
        class={`th-row-wrap${active ? ' active' : ''}${picked ? ' picked' : ''}${canQuickEnd ? ' has-end' : ''}${pickingActive ? ' is-selecting' : ''}`}
      >
        <button
          type="button"
          class={`th-row${active ? ' active' : ''}${picked ? ' picked' : ''}${todayHit ? ` is-${tier}` : ''}`}
          aria-current={active ? 'page' : undefined}
          aria-pressed={pickingActive ? picked : undefined}
          onClick={(e) => {
            if (pickingActive || e.ctrlKey || e.metaKey || e.shiftKey) {
              p.onPick(t, e.shiftKey, e.shiftKey ? selectionOrder() : undefined);
            } else p.onOpen(t);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            p.onThreadMenu(t, e);
          }}
          title={exact ? `${t.title} · ${exact}` : t.title}
        >
          {pickingActive ? (
            <span key="check" class={`th-check${picked ? ' on' : ''}`} aria-hidden="true">
              {picked ? '✓' : ''}
            </span>
          ) : (
            <span key="dot" class={`th-dot st-${state}`} aria-hidden="true" />
          )}
          <span class="tool-mark" style={toolBadgeStyle(t.tool)} title={meta.label}>
            {meta.mono}
          </span>
          <span class="th-main">
            <span class="th-top">
              <span class="th-title">{t.title}</span>
              {t.pinned && (
                <span class="th-pin" title={_t("已置顶")} aria-label={_t("已置顶")}>
                  {_t("置顶")}</span>
              )}
              {todayHit && (
                <span class={`rec-tag is-${tier}`} title={exact ? _tt`今日更新：${exact}` : _t("今日")}>
                  {_t("今日")}</span>
              )}
              <span class={`th-time is-${tier}`} title={exact || undefined}>
                {formatRelativeTime(t.at, now)}
              </span>
            </span>
            {showSub && (statusWord || t.preview || (showProject && projLabel)) ? (
              <span class="th-sub">
                {t.needs ? (
                  <span class={`th-need need-${t.needs}`}>{NEED_WORD[t.needs]}</span>
                ) : t.busy ? (
                  <span class="th-state st-busy">{_t("运行中")}</span>
                ) : t.runtime !== 'idle' ? (
                  <span class="th-state st-open">{place || _t("已打开")}</span>
                ) : null}
                {showProject && projLabel ? <span class="th-proj-tag">{projLabel}</span> : null}
                <span class="th-preview">
                  {t.preview || (!t.needs && t.runtime !== 'idle' && !t.busy ? _t("等待下一条消息") : '')}
                </span>
              </span>
            ) : null}
          </span>
        </button>
        {canQuickEnd && (
          <button
            type="button"
            class="th-end-btn"
            title={t.busy || t.needs === 'confirm' ? _t("结束运行中的对话（记录会保留）") : _t("关闭已打开的对话（记录会保留）")}
            aria-label={_tt`结束对话：${t.title}`}
            onClick={(e) => {
              e.stopPropagation();
              p.onQuickEnd(t);
            }}
          >
            ×
          </button>
        )}
      </div>
    );
  };

  const rows = (items: Thread[], opts = {}) => {
    if (!items.length) return null;
    groups.push(items);
    const render = (t: Thread) => row(t, opts);
    if (items.length <= 12) return items.map(render);
    return <PagedGrid key={q} className="side-page" items={items} render={render} />;
  };
  const teamRow = (card: TeamCardEntry, members: Thread[]) => {
    const active = p.teamOpen === card.id;
    const state = card.confirm ? 'confirm' : card.state === 'running' ? 'busy' : 'idle';
    const tier = getRecencyTier(card.updated, now);
    const todayHit = tier === 'recent' || tier === 'today';
    return (
      <div key={`team:${card.id}`} class="th-team">
        <button
          type="button"
          class={`th-row${active ? ' active' : ''}${todayHit ? ` is-${tier}` : ''}`}
          onClick={() => p.onOpenTeam(card)}
          title={card.goal}
        >
          <span class={`th-dot st-${state}`} aria-hidden="true" />
          <span class="tool-mark team-mark">{_t("协")}</span>
          <span class="th-main">
            <span class="th-top">
              <span class="th-title">{card.goal || _t("协作任务")}</span>
              {todayHit && <span class={`rec-tag is-${tier}`}>{_t("今日")}</span>}
              <span class={`th-time is-${tier}`}>{card.updated ? formatRelativeTime(card.updated, now) : ''}</span>
            </span>
            <span class="th-sub">
              <span class="th-preview">
                {TEAM_MODE[card.mode] || _t("协作")} · {members.length} {_t("位成员")}{card.confirm ? _t(" · 待确认") : ''}
              </span>
            </span>
          </span>
        </button>
        {members.length > 0 && <div class="th-members">{rows(members)}</div>}
      </div>
    );
  };

  const visibleProjectNames: string[] = [];

  const group = (g: ProjectGroup) => {
    const isFolded = isProjectFolded(g.name);
    const members = new Map<string, Thread[]>(g.teams.map((c) => [c.id, []]));
    const live: Thread[] = [], history: Thread[] = [];
    let todayInProj = 0;
    for (const t of g.threads) {
      if (t.at >= today) todayInProj++;
      const team = t.team && members.get(t.team);
      if (team) team.push(t);
      else if (t.runtime !== 'idle' || t.needs) live.push(t);
      else history.push(t);
    }
    const filteredTeams = g.teams;

    visibleProjectNames.push(g.name);

    const showAllHistory = !!more[g.name];
    const shownHistory = showAllHistory ? history : history.slice(0, Math.max(0, HISTORY_SHOWN - live.length));
    const hidden = history.length - shownHistory.length;
    const projTitle = g.latestAt ? _tt`${g.name} · 最近活跃：${formatRelativeTime(g.latestAt, now)}` : g.name;
    const projSelectable = g.threads;

    return (
      <section key={g.name} class={`proj${todayInProj > 0 ? ' has-today' : ''}`}>
        <div
          class="proj-head"
          onContextMenu={(e) => {
            e.preventDefault();
            p.onProjectMenu(g.name, e);
          }}
        >
          {groupCheck(projSelectable, g.name)}
          <button
            type="button"
            class="proj-toggle"
            aria-expanded={!isFolded}
            onClick={() => toggleFold(g.name)}
            title={projTitle}
          >
            <span class={`fold${isFolded ? '' : ' open'}`} aria-hidden="true" />
            <span class="proj-name">{g.name}</span>
            {g.pinned ? <span class="proj-pin" aria-label={_t("已置顶")}>●</span> : null}
            <span class="proj-badges">
              {todayInProj > 0 ? (
                <span class="proj-today" title={_tt`今日有 ${todayInProj} 段对话更新`}>
                  {_t("今日")}{' '}{todayInProj}
                </span>
              ) : null}
              {g.urgent > 0 ? (
                <span class="proj-count need" title={_tt`${g.urgent} 项待处理`}>
                  {g.urgent}
                </span>
              ) : g.busy > 0 ? (
                <span class="proj-count busy" title={_tt`${g.busy} 段正在运行`}>
                  {g.busy}
                </span>
              ) : g.done > 0 ? (
                <span class="proj-count done" title={_tt`${g.done} 段刚完成`}>
                  {g.done}
                </span>
              ) : g.open > 0 ? (
                <span class="proj-count open" title={_tt`${g.open} 段已打开`}>
                  {g.open}
                </span>
              ) : null}
            </span>
          </button>
          <button type="button" class="proj-act" title={_tt`在 ${g.name} 中新建对话`} onClick={() => p.onNew(g.name)}>
            <Plus />
          </button>
          <button
            type="button"
            class="proj-act"
            title={_t("项目操作")}
            onClick={(e) => p.onProjectMenu(g.name, e as unknown as MouseEvent)}
          >
            <Dots />
          </button>
        </div>
        {!isFolded && (
          <div class="proj-body">
            {filteredTeams.map((card) => teamRow(card, members.get(card.id)!))}
            {rows(live.concat(shownHistory))}
            {hidden > 0 && (
              <button type="button" class="th-more" onClick={() => setMore((m) => ({ ...m, [g.name]: true }))}>
                {_t("更早的")}{' '}{hidden} {_t("个对话")}</button>
            )}
            {more[g.name] && history.length > Math.max(0, HISTORY_SHOWN - live.length) && (
              <button type="button" class="th-more" onClick={() => setMore((m) => ({ ...m, [g.name]: false }))}>
                {_t("收起")}</button>
            )}
            {g.threads.length === 0 && g.teams.length === 0 && (
              <button type="button" class="th-more" onClick={() => p.onNew(g.name)}>
                {_t("还没有对话，新建一个")}</button>
            )}
          </div>
        )}
      </section>
    );
  };

  const showProjects = !found && p.groupMode === 'project';
  const renderedProjects = showProjects ? p.model.projects.map(group).filter(Boolean) : [];
  const filteredLoose = showProjects ? p.model.loose : [];
  const looseByFolder: Array<[string, Thread[]]> = [];
  {
    const byFolder = new Map<string, Thread[]>();
    for (const t of filteredLoose) {
      const key = t.folder || '';
      const list = byFolder.get(key);
      if (list) list.push(t);
      else byFolder.set(key, [t]);
    }
    for (const [folder, list] of byFolder) {
      list.sort((a, b) => Number(b.runtime !== 'idle' || !!b.needs) - Number(a.runtime !== 'idle' || !!a.needs) || b.at - a.at);
      looseByFolder.push([folder, list]);
    }
    looseByFolder.sort((a, b) => (b[1][0]?.at || 0) - (a[1][0]?.at || 0));
  }
  const looseGroup = (folder: string, items: Thread[]) => {
    const key = 'folder:' + folder;
    const folded = isProjectFolded(key);
    const name = folder.split(/[\\/]/).filter(Boolean).pop() || _t("其它文件夹");
    return (
      <div key={key} class="proj loose-proj">
        <div class="proj-head">
          <button type="button" class="proj-toggle" aria-expanded={!folded} onClick={() => toggleFold(key)} title={folder}>
            <span class={`fold${folded ? '' : ' open'}`} aria-hidden="true" />
            <span class="proj-name">{name}</span>
            <span class="proj-badges">
              <span class="proj-count open" title={_tt`${items.length} 个对话`}>{items.length}</span>
            </span>
          </button>
        </div>
        {!folded && <div class="proj-body">{rows(items)}</div>}
      </div>
    );
  };
  const allVisibleFolded = visibleProjectNames.length > 0 && visibleProjectNames.every((name) => isProjectFolded(name));

  const toggleAllVisibleProjects = () => {
    const nextFold = !allVisibleFolded;
    setFolded((prev) => {
      const next = { ...prev };
      for (const name of visibleProjectNames) next[name] = nextFold;
      saveMap(FOLD_KEY, next);
      return next;
    });
  };

  // Action-oriented lifecycle shelves with 2000ms Working exit grace (pierced immediately by confirm/failed)
  // and hover/pointer-down sort freeze so rows never jump out from under the cursor.
  const rawStatusBuckets = useMemo(() => {
    const stamp = Date.now();
    const filtered = !found && p.groupMode === 'status' ? scopedThreads : [];
    const urg: Thread[] = [];
    const run: Thread[] = [];
    const don: Thread[] = [];
    const opn: Thread[] = [];
    const pin: Thread[] = [];
    const sav: Thread[] = [];
    for (const t of filtered) {
      const shelf = consoleWorkingGrace.classifyShelf(t.key, toAttentionState(t), stamp);
      if (shelf === 'needs_you') urg.push(t);
      else if (shelf === 'working') run.push(t);
      else if (t.needs === 'done') don.push(t);
      else if (t.runtime !== 'idle') opn.push(t);
      else if (t.pinned) pin.push(t);
      else sav.push(t);
    }
    return { urg, run, don, opn, pin, sav, total: filtered.length };
  }, [scopedThreads, found, p.groupMode, now]);

  const statusBuckets = {
    urg: useOrderHeldWhileEngaged(rawStatusBuckets.urg, (t) => t.key, listEngaged),
    run: useOrderHeldWhileEngaged(rawStatusBuckets.run, (t) => t.key, listEngaged),
    don: useOrderHeldWhileEngaged(rawStatusBuckets.don, (t) => t.key, listEngaged),
    opn: useOrderHeldWhileEngaged(rawStatusBuckets.opn, (t) => t.key, listEngaged),
    pin: useOrderHeldWhileEngaged(rawStatusBuckets.pin, (t) => t.key, listEngaged),
    sav: useOrderHeldWhileEngaged(rawStatusBuckets.sav, (t) => t.key, listEngaged),
    total: rawStatusBuckets.total,
  };

  const statusShelf = (
    key: string,
    title: string,
    items: Thread[],
    tone: 'need' | 'busy' | 'done' | 'open' | 'pin' | 'saved',
    opts: { limit?: number; action?: { label: string; danger?: boolean; onClick: () => void } } = {},
  ) => {
    if (items.length === 0) return null;
    const isFolded = !!statusFolded[key];
    const shown = opts.limit && !moreStatusSaved ? items.slice(0, opts.limit) : items;
    const hidden = items.length - shown.length;
    return (
      <section key={key} class={`status-shelf tone-${tone}`}>
        <div class="proj-head">
          {groupCheck(items, title)}
          <button
            type="button"
            class="proj-toggle"
            aria-expanded={!isFolded}
            onClick={() => toggleStatusFold(key)}
          >
            <span class={`fold${isFolded ? '' : ' open'}`} aria-hidden="true" />
            <span class="proj-name">{title}</span>
            <span class="proj-badges">
              <span class={`proj-count ${tone === 'need' ? 'need' : tone === 'busy' ? 'busy' : tone === 'done' ? 'done' : tone === 'open' ? 'open' : 'muted'}`}>
                {items.length}
              </span>
            </span>
          </button>
          {!pickingActive && opts.action && (
            <button
              type="button"
              class={`link-btn shelf-act${opts.action.danger ? ' danger-link' : ''}`}
              onClick={opts.action.onClick}
            >
              {opts.action.label}
            </button>
          )}
        </div>
        {!isFolded && (
          <div class="proj-body">
            {rows(shown, { withPreview: tone === 'need' || tone === 'busy' || tone === 'done', showProject: true })}
            {hidden > 0 && (
              <button type="button" class="th-more" onClick={() => setMoreStatusSaved(true)}>
                {_t("更早的")}{' '}{hidden} {_t("个对话")}</button>
            )}
            {opts.limit && moreStatusSaved && items.length > opts.limit && (
              <button type="button" class="th-more" onClick={() => setMoreStatusSaved(false)}>
                {_t("收起")}</button>
            )}
          </div>
        )}
      </section>
    );
  };

  const allScopedPicked = scopedThreads.length > 0 && scopedThreads.every((t) => p.picked[t.key]);
  const allIdlePicked = scopedIdleEndable.length > 0 && scopedIdleEndable.every((t) => p.picked[t.key]);
  const allActivePicked = scopedActiveEndable.length > 0 && scopedActiveEndable.every((t) => p.picked[t.key]);

  const statusRunEndable = useMemo(() => statusBuckets.run.filter((t) => canEnd(t).ok), [statusBuckets.run]);
  const statusOpenEndable = useMemo(() => statusBuckets.opn.filter((t) => canEnd(t).ok), [statusBuckets.opn]);

  return (
    <aside class="sidebar" data-focus-region="sidebar" data-console-idle={query ? 'keep' : undefined}>
      <div class="side-top">
        <div class="side-brand-row">
          <button type="button" class="brand" onClick={p.onHome} title={_t("返回总览 (Ctrl+0)")}>
            <span class="brand-name brand-script">Pocket Agents</span>
          </button>
          <span class="side-brand-tools">
            <button type="button" class="kbd-trigger" onClick={p.onPalette} title={_t("快速跳转与命令 (Ctrl+K)")}>
              <SearchIcon />
              <kbd>Ctrl+K</kbd>
            </button>
            <button type="button" class="side-toggle-btn" onClick={p.onToggleSide} title={_t("折叠侧边栏")} aria-label={_t("折叠侧边栏")}>
              <SideToggleIcon />
            </button>
          </span>
        </div>

        <div class="side-cta-row">
          <button type="button" class="new-btn" onClick={() => p.onNew()} title={_t("新建对话 (Ctrl+N)")}>
            <Plus />
            <span>{_t("新建对话")}</span>
            <kbd class="btn-kbd">Ctrl+N</kbd>
          </button>
          {canTeam && (
            <button
              type="button"
              class="side-sub-cta"
              onClick={() => p.onNewTeam()}
              title={_t("发起多 AI 协作（分工、写审、比稿）")}
            >
              <TeamIcon />
              <span>{_t("发起协作")}</span>
            </button>
          )}
        </div>

        <nav class="side-nav" aria-label={_t("工作区导航")}>
          <button
            type="button"
            class={`nav-item${p.activeNav === 'overview' ? ' on' : ''}`}
            aria-current={p.activeNav === 'overview' ? 'page' : undefined}
            onClick={p.onHome}
          >
            <HomeIcon />
            <span class="nav-label">{_t("对话总览")}</span>
            {urgent.length > 0 ? (
              <span class="nav-badge is-bad" title={_tt`${urgent.length} 项待处理`}>
                {urgent.length}
              </span>
            ) : doneThreads.length > 0 ? (
              <span class="nav-badge is-good" title={_tt`${doneThreads.length} 段刚完成`}>
                {doneThreads.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            class={`nav-item${p.activeNav === 'board' ? ' on' : ''}`}
            aria-current={p.activeNav === 'board' ? 'page' : undefined}
            onClick={p.onOpenBoard}
            title={_t("同屏查看多个进行中与已打开的对话，快速批准确认与追问")}
          >
            <BoardIcon />
            <span class="nav-label">{_t("并行看板")}</span>
            {runningTotal > 0 ? (
              <span class="nav-badge is-busy" title={_tt`${runningTotal} 段正在运行`}>
                {runningTotal}
              </span>
            ) : openTotal > 0 ? (
              <span class="nav-badge" title={_tt`${openTotal} 段已打开`}>
                {openTotal}
              </span>
            ) : null}
          </button>

          {(canTeam || teamCards.length > 0) && (
            <button
              type="button"
              class={`nav-item${p.activeNav === 'teams' ? ' on' : ''}`}
              aria-current={p.activeNav === 'teams' ? 'page' : undefined}
              onClick={p.onOpenTeams}
              title={_t("查看和管理已有的多 AI 协作任务")}
            >
              <TeamIcon />
              <span class="nav-label">{_t("多AI协作")}</span>
              {activeTeamCount > 0 ? (
                <span class="nav-badge is-busy">{activeTeamCount}</span>
              ) : teamCards.length > 0 ? (
                <span class="nav-badge">{teamCards.length}</span>
              ) : null}
            </button>
          )}

          {(hasWork || hasChains) && (
            <button
              type="button"
              class={`nav-item${p.activeNav === 'automations' ? ' on' : ''}`}
              aria-current={p.activeNav === 'automations' ? 'page' : undefined}
              onClick={p.onOpenAutomations}
              title={_t("查看定时任务和对话接力")}
            >
              <ClockIcon />
              <span class="nav-label">{_t("定时接力")}</span>
              {p.autoCount > 0 ? <span class="nav-badge">{p.autoCount}</span> : null}
            </button>
          )}
        </nav>


        <div class="side-search-wrap">
          <SearchIcon />
          <input
            ref={searchBox}
            type="search"
            class="side-search"
            aria-label={_t("搜索对话、项目、工具或消息")}
            placeholder={_t("搜索对话、项目或消息")}
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.isComposing || e.keyCode === 229) return;
              if (e.key === 'Escape' && query) {
                e.preventDefault();
                setQuery('');
              } else if (found?.length && (e.key === 'ArrowDown' || e.key === 'Enter')) {
                e.preventDefault();
                if (e.key === 'Enter') {
                  if (pickingActive) p.onPick(found[0], false);
                  else p.onOpen(found[0]);
                } else {
                  e.currentTarget.closest('aside')?.querySelector<HTMLElement>('.search-scroll .th-row')?.focus();
                }
              }
            }}
          />
          {query && (
            <button type="button" class="search-clear" aria-label={_t("清除搜索")} onClick={() => {
              setQuery('');
              searchBox.current?.focus();
            }}>
              ×
            </button>
          )}
        </div>

        {showLiveBar && (
          <div class="side-live-bar" role="region" aria-label={_t("运行对话快捷管理")}>
            <span
              class="side-live-summary"
              title={_tt`当前共有 ${allEndable.length} 个可关闭的运行/已打开对话（空闲 ${allEndable.filter(isIdleEndable).length} 个）`}
            >
              <span class={`side-live-dot${scopedActiveEndable.length > 0 ? ' is-busy' : ''}`} aria-hidden="true" />
              {q ? _tt`可关闭 ${scopedEndable.length}` : _tt`运行对话 ${allEndable.length}`}
            </span>
            <span class="side-live-acts">
              {scopedIdleEndable.length > 0 ? (
                <button
                  type="button"
                  class="link-btn"
                  onClick={() => p.onRequestBatchEnd(scopedIdleEndable, _t("关闭空闲对话"))}
                  title={_tt`关闭当前列表中的 ${scopedIdleEndable.length} 个空闲已打开对话（记录会保留）`}
                >
                  {_t("关空闲 (")}{scopedIdleEndable.length})
                </button>
              ) : scopedEndable.length > 0 ? (
                <button
                  type="button"
                  class="link-btn danger-link"
                  onClick={() => p.onRequestBatchEnd(scopedEndable, _t("结束运行中的对话"))}
                  title={_tt`结束当前列表中的 ${scopedEndable.length} 个运行对话（记录会保留）`}
                >
                  {_t("全结束 (")}{scopedEndable.length})
                </button>
              ) : null}
              <button
                type="button"
                class="link-btn"
                onClick={() => p.onSelectMode(true)}
                title={_t("进入多选模式，可按项目或逐条勾选后批量关闭")}
              >
                {_t("多选")}</button>
            </span>
          </div>
        )}

        {pickingActive && (
          <div class="side-batch" role="region" aria-label={_t("侧栏多选操作")}>
            <div class="side-batch-head">
              <span>{_t("已选")}{' '}{pickedList.length} {_t("项")}</span>
              <button type="button" class="link-btn" onClick={exitSelectMode}>
                {_t("完成")}</button>
            </div>
            <div class="side-batch-picks">
              {scopedThreads.length > 0 && (
                <button
                  type="button"
                  class={`batch-pick-pill${allScopedPicked ? ' on' : ''}`}
                  onClick={() => toggleGroupPicked(scopedThreads)}
                >
                  {allScopedPicked ? _t("取消全选") : _tt`全选 (${scopedThreads.length})`}
                </button>
              )}
              {scopedIdleEndable.length > 0 && (
                <button
                  type="button"
                  class={`batch-pick-pill${allIdlePicked ? ' on' : ''}`}
                  onClick={() => toggleGroupPicked(scopedIdleEndable)}
                  title={_t("选择当前列表中所有空闲已打开、可安全关闭的对话")}
                >
                  {_t("选空闲 (")}{scopedIdleEndable.length})
                </button>
              )}
              {scopedActiveEndable.length > 0 && (
                <button
                  type="button"
                  class={`batch-pick-pill${allActivePicked ? ' on' : ''}`}
                  onClick={() => toggleGroupPicked(scopedActiveEndable)}
                  title={_t("选择当前列表中正在运行或待确认的对话")}
                >
                  {_t("选运行中 (")}{scopedActiveEndable.length})
                </button>
              )}
            </div>
            <div class="side-batch-acts">
              <button
                type="button"
                class="btn quiet small is-danger"
                disabled={pickedEndable === 0}
                onClick={() => p.onBatchAction('end', pickedList)}
              >
                {_t("结束")}{pickedEndable > 0 ? ` (${pickedEndable})` : ''}
              </button>
              <button
                type="button"
                class="btn quiet small"
                disabled={pickedStoppable === 0}
                onClick={() => p.onBatchAction('stop', pickedList)}
              >
                {_t("停止")}{pickedStoppable > 0 ? ` (${pickedStoppable})` : ''}
              </button>
              <button
                type="button"
                class="btn quiet small"
                disabled={pickedList.length === 0}
                onClick={() => p.onBatchAction('read', pickedList)}
              >
                {_t("已读")}</button>
              <button
                type="button"
                class="btn quiet small"
                disabled={pickedArchivable === 0}
                onClick={() => p.onBatchAction('archive', pickedList)}
              >
                {_t("归档")}{pickedArchivable > 0 ? ` (${pickedArchivable})` : ''}
              </button>
            </div>
          </div>
        )}
      </div>

      {found ? (
        <SearchResults
          key={q}
          items={found}
          onReturn={() => searchBox.current?.focus()}
          renderRow={(t) => row(t, { withPreview: true, showProject: true })}
        />
      ) : (
        <div
          class="side-scroll"
          onPointerEnter={() => setListEngaged(true)}
          onPointerLeave={() => setListEngaged(false)}
          onPointerDown={() => setListEngaged(true)}
        >
            <section class="side-sec">
              <div class="side-label side-list-head">
                <span>{p.groupMode === 'status' ? _t("对话分类") : _t("项目")}</span>
                <span class="side-head-acts">
                  <span class="view-switch" role="group" aria-label={_t("列表分组方式")}>
                    <button
                      type="button"
                      class={p.groupMode === 'project' ? 'on' : ''}
                      onClick={() => p.onGroupMode('project')}
                      title={_t("按项目文件夹分组")}
                    >
                      {_t("按项目")}</button>
                    <button
                      type="button"
                      class={p.groupMode === 'status' ? 'on' : ''}
                      onClick={() => p.onGroupMode('status')}
                      title={_t("按运行状态分组（待处理 / 运行中 / 已打开 / 历史）")}
                    >
                      {_t("按状态")}</button>
                  </span>
                  {!pickingActive && !showLiveBar && p.model.all.length > 0 && (
                    <button
                      type="button"
                      class="link-btn"
                      onClick={() => p.onSelectMode(true)}
                      title={_t("多选对话以批量关闭、停止或归档")}
                    >
                      {_t("多选")}</button>
                  )}
                  {p.groupMode === 'project' && visibleProjectNames.length >= 2 && (
                    <button
                      type="button"
                      class="link-btn"
                      onClick={toggleAllVisibleProjects}
                      title={allVisibleFolded ? _t("展开全部项目") : _t("收起全部项目")}
                    >
                      {allVisibleFolded ? _t("展开") : _t("收起")}
                    </button>
                  )}
                  {p.groupMode === 'project' && (
                    <button type="button" class="link-btn" onClick={p.onAddProject} title={_t("添加项目文件夹")}>
                      {_t("添加")}</button>
                  )}
                </span>
              </div>

              {p.groupMode === 'status' ? (
                statusBuckets.total === 0 ? (
                  <div class="side-empty">{_t("还没有对话记录")}</div>
                ) : (
                  <div class="status-shelves">
                    {statusShelf('attention', statusBuckets.urg.some((t) => t.needs === 'failed') ? _t("需要你处理") : _t("需要确认"), statusBuckets.urg, 'need', {
                      action: statusBuckets.urg.some((t) => t.needs === 'failed')
                        ? { label: _t("全部已读"), onClick: p.onSeenAll }
                        : undefined,
                    })}
                    {statusShelf('running', _t("运行中"), statusBuckets.run, 'busy', {
                      action:
                        statusRunEndable.length > 0
                          ? {
                              label: _t("全部结束"),
                              danger: true,
                              onClick: () => p.onRequestBatchEnd(statusRunEndable, _t("结束运行中的对话")),
                            }
                          : undefined,
                    })}
                    {statusShelf('done', _t("刚完成"), statusBuckets.don, 'done', {
                      action: { label: _t("全部已读"), onClick: p.onSeenAll },
                    })}
                    {statusShelf('open', _t("已打开"), statusBuckets.opn, 'open', {
                      action:
                        statusOpenEndable.length > 0
                          ? {
                              label: _t("全部关闭"),
                              onClick: () => p.onRequestBatchEnd(statusOpenEndable, _t("关闭已打开的对话")),
                            }
                          : undefined,
                    })}
                    {statusShelf('pinned', _t("已置顶"), statusBuckets.pin, 'pin')}
                    {statusShelf('saved', _t("最近记录"), statusBuckets.sav, 'saved', { limit: STATUS_HISTORY_SHOWN })}
                  </div>
                )
              ) : p.model.projects.length === 0 ? (
                <button type="button" class="th-more" onClick={p.onAddProject}>
                  {_t("添加第一个项目文件夹")}</button>
              ) : renderedProjects.length === 0 && !filteredLoose.length ? (
                <div class="side-empty">{_t("还没有对话记录")}</div>
              ) : (
                renderedProjects
              )}
            </section>

            {p.groupMode === 'project' && filteredLoose.length > 0 && (
              <section class="side-sec">
                <div class="side-label">
                  <span>{_t("其它文件夹")}</span>
                </div>
                {looseByFolder.map(([folder, items]) => looseGroup(folder, items))}
              </section>
            )}
        </div>
      )}

      <div class="side-foot">
        <button type="button" class="foot-btn" onClick={p.onSettings} title={_t("外观、版本更新、连接与 AI 工具")}>
          <Gear />
          <span>{_t("设置")}</span>
          {p.device?.newer ? <span class="rec-tag is-recent">{_t("新版")}</span> : null}
        </button>
        <button
          type="button"
          class={`conn conn-btn ${p.connected && p.device?.online ? 'on' : 'off'}`}
          onClick={p.onSettings}
          title={_t("查看连接线路与手机扫码配对")}
        >
          <span class="conn-dot" />
          {!p.connected ? _t("正在重连") : !p.device?.online ? _t("电脑离线") : p.device.enabled === false ? _t("远控已关闭") : p.route}
        </button>
      </div>
    </aside>
  );
}

const NEED_WORD: Record<string, string> = { confirm: _t("等你确认"), failed: _t("出错"), done: _t("已完成") };
const TEAM_MODE: Record<string, string> = { lead: _t("分工"), review: _t("写审"), race: _t("比稿"), compare: _t("比稿"), discuss: _t("讨论") };

const FOLD_KEY = 'rcli-console-folded-v1';
const STATUS_FOLD_KEY = 'rcli-console-status-folded-v1';

function loadMap(key: string): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
}
function saveMap(key: string, map: Record<string, boolean>) {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // lasts as long as the page
  }
}

export const Plus = () => (
  <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
  </svg>
);
export const Dots = () => (
  <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <circle cx="4.5" cy="10" r="1.5" fill="currentColor" />
    <circle cx="10" cy="10" r="1.5" fill="currentColor" />
    <circle cx="15.5" cy="10" r="1.5" fill="currentColor" />
  </svg>
);
const Gear = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6" />
    <path
      d="M10 2.8v2M10 15.2v2M2.8 10h2M15.2 10h2M4.9 4.9l1.4 1.4M13.7 13.7l1.4 1.4M4.9 15.1l1.4-1.4M13.7 6.3l1.4-1.4"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
    />
  </svg>
);
export const SideToggleIcon = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <rect x="2.8" y="3.2" width="14.4" height="13.6" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" />
    <path d="M7.8 3.6v12.8" stroke="currentColor" stroke-width="1.5" />
  </svg>
);
const SearchIcon = () => (
  <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <circle cx="8.8" cy="8.8" r="5" fill="none" stroke="currentColor" stroke-width="1.6" />
    <path d="m12.8 12.8 3.6 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
  </svg>
);
const ModeIcon = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
    <path d="M4 6.5h10M11 3.5l3 3-3 3M16 13.5H6M9 10.5l-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
);
const HomeIcon = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <rect x="3" y="3" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="11" y="3" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="3" y="11" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="11" y="11" width="6" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
  </svg>
);
const TeamIcon = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <circle cx="7.5" cy="7" r="2.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <path d="M3.2 15.5c.6-2.2 2.1-3.3 4.3-3.3s3.7 1.1 4.3 3.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    <circle cx="13.8" cy="7.5" r="2" fill="none" stroke="currentColor" stroke-width="1.5" />
    <path d="M13 12.5c1.7.2 3 1.2 3.6 3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
  </svg>
);
const ClockIcon = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <path d="M10 6.5V10l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
);
const BoardIcon = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <rect x="2.8" y="3.5" width="6.2" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="11" y="3.5" width="6.2" height="6" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="11" y="11.5" width="6.2" height="5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
  </svg>
);
