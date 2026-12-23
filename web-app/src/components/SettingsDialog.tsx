import { useEffect, useState } from 'preact/hooks';
import { fetchComputerInfo, fetchRoutesInfo, postDesktopMessage, terminalOp } from '../runtime/api';
import { AGENT_CATALOG } from '../runtime/agentsCatalog';
import { toolBadgeStyle, toolLabel, toolMeta, type DeviceInfo, type RouteEntry } from '../runtime/types';
import { Dialog } from './Dialog';
import { PhoneConnect } from './PhoneConnect';
import { _t, _tt, getLang, setLang } from '../runtime/i18n';

interface Props {
  device: DeviceInfo | null;
  skin: string;
  onSkin: (skin: string) => void;
  sessionLimit: string;
  onSessionLimit: (value: string) => void;
  onToast?: (text: string, bad?: boolean) => void;
  onOpenConnectionMode: () => void;
  onReplayOnboarding: () => void;
  onClose: () => void;
}

const SKINS: Array<{ id: string; label: string; side: string; main: string; ink: string }> = [
  { id: 'pixel', label: _t("浅色"), side: '#f2f2f7', main: '#ffffff', ink: '#1c1c1e' },
  { id: 'night', label: _t("深色"), side: '#181818', main: '#222222', ink: '#e6e6e6' },
  { id: 'auto', label: _t("跟随系统"), side: '#f2f2f7', main: '#222222', ink: '#e6e6e6' },
];

const SESSION_LIMITS: Array<{ id: string; label: string }> = [
  { id: '20', label: '20' },
  { id: '50', label: '50' },
  { id: '100', label: '100' },
  { id: '200', label: '200' },
  { id: 'all', label: _t("全部") },
];

const LANGS: Array<{ id: 'zh' | 'en'; label: string }> = [
  { id: 'zh', label: '简体中文' },
  { id: 'en', label: 'English' },
];

// as the phone names them (web/me.js)
const WINDOWS: Record<string, string> = { five_hour: _t("5 小时"), seven_day: _t("本周") };
function windowName(name: string): string {
  if (WINDOWS[name]) return WINDOWS[name];
  if (/_five_hour$/.test(name)) return _t("5 小时");
  if (/_seven_day$/.test(name)) return _t("本周");
  const minutes = /^(\d+)m$/.exec(name);
  if (minutes) return Number(minutes[1]) >= 1440 ? _tt`${Math.round(Number(minutes[1]) / 1440)} 天` : _tt`${Math.round(Number(minutes[1]) / 60)} 小时`;
  return name;
}

const ROUTE: Record<string, string> = { lan: _t("局域网"), tailscale: 'Tailscale', tunnel: _t("公网隧道"), own: _t("自建中转"), public: _t("公共中转") };

const TABS: Array<{ id: 'general' | 'connect' | 'devices' | 'help'; label: string }> = [
  { id: 'general', label: _t("通用") },
  { id: 'connect', label: _t("手机连接") },
  { id: 'devices', label: _t("设备管理") },
  { id: 'help', label: _t("帮助") },
];

const HELP_TOPICS: Array<{ q: string; a: string }> = [
  { q: _t("手机怎么连接这台电脑？"), a: _t("手机和电脑连同一个 Wi‑Fi 时，用手机扫电脑窗口里的二维码就能连上，最快。不在同一网络时，打开「连接模式」选「公网隧道」（自动得到一个临时 HTTPS 地址）或「自建中转」（有服务器时用，地址固定）。连接方式随时可以切换。") },
  { q: _t("手机能做什么？"), a: _t("看每个对话现在的状态、发一句补充的话、回答 AI 的确认请求、停止正在跑的回答，以及在手机上打开完整的终端。任务一直在电脑上执行，对话也留在电脑上原来的应用里。") },
  { q: _t("手机发的消息送到哪里去？"), a: _t("送到电脑上正在运行的同一个 AI 对话：Claude Code、Codex（命令行或桌面版）、DeepSeek Harness、Antigravity CLI 等。手机只是在远端接着说，不会另开一份。") },
  { q: _t("怎么再装一个 AI 工具？"), a: _t("在「设备管理」里点未安装工具右边的「安装」，会给出它的官方安装命令。把命令复制到 PowerShell 里运行，装好后这里会自动显示为已安装。") },
  { q: _t("AI 要求确认权限时，在哪里回答？"), a: _t("Claude Code 和 Codex 发出的确认请求，会同时出现在电脑端窗口和手机应用里。在手机上点「允许」或「拒绝」就行，两边哪边先回答都算数。") },
  { q: _t("连不上怎么办？"), a: _t("先看电脑端窗口是否在运行、右键托盘图标里「远程控制」是否已开启；再看连接模式选的是否适合当前的网络。需要更详细的说明，可以看仓库里的 docs/GUIDE.md 和 docs/HELP.md。") },
];

export function SettingsDialog({ device, skin, onSkin, sessionLimit, onSessionLimit, onToast, onOpenConnectionMode, onReplayOnboarding, onClose }: Props) {
  const [tab, setTab] = useState<'general' | 'connect' | 'devices' | 'help'>('general');
  const [routes, setRoutes] = useState<RouteEntry[]>(device?.routes || []);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [copied, setCopied] = useState('');
  const [updating, setUpdating] = useState(false);
  const [computer, setComputer] = useState<any>(null);
  const [installing, setInstalling] = useState('');
  const lang = getLang();
  const desktop = typeof (window as any).chrome?.webview?.postMessage === 'function';
  const canRemoteUpdate = Boolean(device?.features?.includes('update'));

  const reloadRoutes = () => {
    setLoadingRoutes(true);
    fetchRoutesInfo()
      .then((res) => setRoutes((res.routes as RouteEntry[]) || []))
      .catch(() => {})
      .finally(() => setLoadingRoutes(false));
  };

  useEffect(() => {
    reloadRoutes();
    fetchComputerInfo().then(setComputer).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'devices' && !computer) fetchComputerInfo().then(setComputer).catch(() => {});
  }, [tab]);

  const copy = async (text: string, said: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      onToast?.(said);
      window.setTimeout(() => setCopied((cur) => (cur === text ? '' : cur)), 1600);
    } catch {
      onToast?.(_t("复制失败，请手动选择复制"), true);
    }
  };

  const triggerUpdate = async () => {
    if (updating) return;
    if (desktop) {
      postDesktopMessage('check-update');
      onToast?.(_t("正在检查更新…"));
      return;
    }
    if (!canRemoteUpdate) return;
    setUpdating(true);
    try {
      await terminalOp({ action: 'update' });
      onToast?.(_t("已通知电脑端检查并安装更新"));
    } catch (err: any) {
      onToast?.(err?.message || _t("检查更新失败"), true);
    } finally {
      setUpdating(false);
    }
  };

  const quotas = (device?.quotas || []).filter((q) => q.windows?.length);
  const activeSkin = skin === 'auto' ? 'auto' : skin === 'night' ? 'night' : 'pixel';
  const installed = new Set(device?.tools || []);
  const agents = AGENT_CATALOG;
  const haveCount = agents.filter((a) => installed.has(a.id)).length;
  const infoRows: Array<[string, string]> = [
    [_t("设备名"), String(computer?.name || '—')],
    [_t("电脑端版本"), `v${computer?.version || device?.version || '—'}`],
    [_t("系统"), 'Windows'],
    [_t("环境编号"), (device?.environment_id || '').slice(0, 12) || '—'],
    [_t("当前线路"), (device?.routes || []).map((r) => ROUTE[r.kind] || r.kind).filter((v, i, all) => all.indexOf(v) === i).join(' / ') || '—'],
    [_t("状态"), !device?.online ? _t("电脑离线") : device?.enabled === false ? _t("远程控制已关闭") : _t("在线")],
  ];

  return (
    <Dialog title={_t("设置")} wide onClose={onClose}>
      <div class="set-layout">
        <nav class="set-tabs" role="tablist" aria-label={_t("设置分类")}>
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} class={`set-tab${tab === t.id ? ' on' : ''}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>

        <div class="set-panes">
          {tab === 'general' && (
            <>
              <section class="set-sec">
                <h3>{_t("外观")}</h3>
                <div class="skins">
                  {SKINS.map((s) => (
                    <button key={s.id} type="button" data-choice={s.id} aria-pressed={activeSkin === s.id} class={`skin${activeSkin === s.id ? ' on' : ''}`} onClick={() => onSkin(s.id)}>
                      <span class="skin-pic" aria-hidden="true">
                        <span style={{ background: s.side }} />
                        <span style={{ background: s.main }}>
                          <i style={{ background: s.ink }} />
                        </span>
                      </span>
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section class="set-sec">
                <h3>{_t("语言")}</h3>
                <p class="muted small">{_t("界面语言。切换后会重新加载控制台。")}</p>
                <div class="lang-opts" role="group" aria-label={_t("界面语言")}>
                  {LANGS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      class={`lang-opt${lang === l.id ? ' on' : ''}`}
                      aria-pressed={lang === l.id}
                      data-lang={l.id}
                      onClick={() => { if (lang !== l.id) setLang(l.id); }}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </section>

              <section class="set-sec">
                <h3>{_t("最近对话")}</h3>
                <p class="muted small">{_t("列表中只显示最近活跃的若干个对话；正在运行和置顶的对话始终保留。")}</p>
                <div class="limit-opts" role="group" aria-label={_t("最近对话数量")}>
                  {SESSION_LIMITS.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      class={`limit-opt${sessionLimit === o.id ? ' on' : ''}`}
                      aria-pressed={sessionLimit === o.id}
                      data-limit={o.id}
                      onClick={() => onSessionLimit(o.id)}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </section>

              <section class="set-sec">
                <div class="set-sec-head">
                  <h3>{_t("电脑端与更新")}</h3>
                  {device?.newer ? <span class="rec-tag is-recent">{_t("有新版本 v")}{device.newer}</span> : null}
                </div>
                {device?.version && (
                  <div class="kv">
                    <span>{_t("当前电脑端版本")}</span>
                    <strong>v{device.version}</strong>
                  </div>
                )}
                <div class="row-btns">
                  {(desktop || canRemoteUpdate) && (
                    <button type="button" class={`btn ${device?.newer ? 'primary' : 'quiet'} small`} disabled={updating} onClick={triggerUpdate}>
                      {updating ? _t("正在检查…") : device?.newer ? _tt`立即更新到 v${device.newer}` : _t("检查更新")}
                    </button>
                  )}
                  {desktop && (
                    <button type="button" class="btn quiet small" onClick={() => postDesktopMessage('open-settings')}>
                      {_t("后台设置")}</button>
                  )}
                  <button type="button" class="btn quiet small" onClick={onReplayOnboarding}>
                    {_t("再看一次新手指引")}</button>
                </div>
              </section>

              <section class="set-sec">
                <div class="set-sec-head">
                  <h3>{_t("连接模式")}</h3>
                  <button type="button" class="link-btn" disabled={loadingRoutes} onClick={reloadRoutes}>
                    {loadingRoutes ? _t("刷新中…") : _t("刷新线路")}
                  </button>
                </div>
                <p class="muted small">{_t("局域网直连、公网隧道、自建中转，按你所在的网络选一个。点右边查看推荐配置。")}</p>
                <div class="row-btns">
                  <button type="button" class="btn quiet small" onClick={onOpenConnectionMode}>
                    {_t("连接模式与配置参考")}</button>
                </div>
                {routes.length > 0 ? (
                  <div class="routes">
                    {routes.map((r) => (
                      <div key={r.url} class="route">
                        <span class="chip soft">{ROUTE[r.kind] || r.kind}</span>
                        <code title={r.url}>{r.url}</code>
                        <button type="button" class="link-btn route-copy" onClick={() => copy(r.url, _t("已复制连接地址"))}>
                          {copied === r.url ? _t("已复制") : _t("复制")}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p class="muted small">{_t("暂未检测到可用连接线路。")}</p>
                )}
              </section>

              {quotas.length > 0 && (
                <section class="set-sec">
                  <h3>{_t("额度")}</h3>
                  {quotas.map((q) =>
                    (q.windows.some((w) => !w.group) ? q.windows.filter((w) => !w.group) : q.windows).map((w) => {
                      const used = Math.min(100, Math.max(0, w.used));
                      return (
                        <div key={`${q.tool}:${w.name}`} class="quota">
                          <span class="quota-name">
                            {w.group || toolLabel(q.tool)} · {windowName(w.name)}
                          </span>
                          <span class={`quota-bar${used >= 80 ? ' high' : used > 50 ? ' elevated' : ''}`}>
                            <span style={{ width: `${used}%` }} />
                          </span>
                          <span class="quota-n">{_t("已用")}{' '}{Number(used.toFixed(1))}%</span>
                        </div>
                      );
                    }),
                  )}
                </section>
              )}
            </>
          )}

          {tab === 'connect' && <PhoneConnect onToast={onToast} />}

          {tab === 'devices' && (
            <>
              <section class="set-sec">
                <div class="set-sec-head">
                  <h3>{_t("AI 工具")}</h3>
                  <span class="muted small">{_t("已安装")}{' '}{haveCount} / {agents.length}</span>
                </div>
                <p class="muted small">{_t("已经装好的工具会自动出现在新对话和左侧列表里；没装的点「安装」查看安装命令，装好回到这里会自动显示已安装。")}</p>
                <div class="agent-list">
                  {agents.map((a) => {
                    const ok = installed.has(a.id);
                    const open = installing === a.id;
                    return (
                      <div key={a.id} class={`agent-row${ok ? ' ok' : ''}`}>
                        <div class="agent-line">
                          <span class="tool-mark tiny" style={toolBadgeStyle(a.id)}>{toolMeta(a.id).mono}</span>
                          <span class="agent-name">
                            <b>{a.name}</b>
                            <small>{a.note}</small>
                          </span>
                          {ok ? (
                            <span class="agent-state ok">{_t("已安装")}</span>
                          ) : (
                            <button type="button" class="btn quiet small" onClick={() => setInstalling(open ? '' : a.id)}>
                              {open ? _t("收起") : _t("安装")}
                            </button>
                          )}
                        </div>
                        {open && !ok && (
                          <div class="agent-install">
                            {a.command ? (
                              <>
                                <p class="muted small">{_t("在 Windows PowerShell 里运行下面这行，装好后回到这里会自动显示「已安装」：")}</p>
                                <pre class="install-cmd"><code>{a.command}</code></pre>
                                <div class="row-btns">
                                  <button type="button" class="btn primary small" onClick={() => copy(a.command || '', _t("已复制安装命令"))}>
                                    {copied === a.command ? _t("已复制") : _t("复制命令")}
                                  </button>
                                  <button type="button" class="btn quiet small" onClick={() => window.open(a.docs, '_blank')}>
                                    {_t("官方文档")}</button>
                                </div>
                              </>
                            ) : (
                              <>
                                <p class="muted small">{_t("这个工具需要先在电脑上装好它的客户端（没有单独的命令行安装命令）。装好之后这里会自动显示「已安装」。")}</p>
                                <div class="row-btns">
                                  <button type="button" class="btn quiet small" onClick={() => window.open(a.docs, '_blank')}>
                                    {_t("打开官方说明")}</button>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section class="set-sec">
                <h3>{_t("设备信息")}</h3>
                {infoRows.map(([k, v]) => (
                  <div key={k} class="kv">
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </section>
            </>
          )}

          {tab === 'help' && (
            <section class="set-sec">
              <h3>{_t("帮助")}</h3>
              <p class="muted small">{_t("关于连接、发消息和权限确认的常见问题。完整文档在仓库的 docs/GUIDE.md 与 docs/HELP.md。")}</p>
              <div class="help-list">
                {HELP_TOPICS.map((h) => (
                  <details key={h.q} class="help-item">
                    <summary>{h.q}</summary>
                    <p>{h.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </Dialog>
  );
}
