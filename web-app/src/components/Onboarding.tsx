import { useEffect, useState } from 'preact/hooks';
import type { DeviceInfo } from '../runtime/types';
import { _t, _tt } from '../runtime/i18n';

/**
 * First-run guide of the desktop console (Pocket Agents window).
 * Five pages in the same clean style as the phone app's guide: script brand at the top-left, a large title,
 * a short explanation, a right-hand preview, and a pill button. It follows the console's theme: white on the
 * light look, black on the dark one. Shown once (localStorage rcli-onboarded); afterwards never again.
 */

const TOOL_ROWS: Array<{ id: string; name: string; note: string }> = [
  { id: 'claude', name: 'Claude Code', note: _t("对话、确认请求与终端") },
  { id: 'codex', name: 'Codex', note: _t("对话、队列与桌面版") },
  { id: 'dsh', name: 'DeepSeek Harness', note: _t("DSH NEXT 的对话与 ACP 桥接") },
  { id: 'agy', name: 'Antigravity CLI', note: _t("对话与终端") },
  { id: 'copilot', name: 'GitHub Copilot', note: _t("对话与终端") },
];

const MODES: Array<{ title: string; note: string }> = [
  { title: _t("局域网直连"), note: _t("电脑和手机在同一个 Wi-Fi，扫二维码就连上，最快。") },
  { title: _t("公网隧道"), note: _t("不在同一网络时，电脑端一键开出临时 HTTPS 地址。") },
  { title: _t("自建中转"), note: _t("有服务器（或常开的电脑）时，用固定地址更稳。") },
];

const STEPS: Array<{ n: string; title: string; note: string }> = [
  { n: '1', title: _t("打开电脑上的 Pocket Agents"), note: _t("在「连接」页选择一种连接方式。") },
  { n: '2', title: _t("手机扫码添加电脑"), note: _t("扫窗口里的二维码，自动完成配对。") },
  { n: '3', title: _t("在手机上接着用"), note: _t("看进度、发消息、点确认，对话仍在原来的地方。") },
];

type Props = { device: DeviceInfo | null; onDone: () => void };

export function Onboarding({ device, onDone }: Props) {
  const [page, setPage] = useState(0);
  const [dir, setDir] = useState(0);       // 1: forward, -1: back, 0: first paint
  const [leaving, setLeaving] = useState(false);
  const go = (next: number) => {
    const target = Math.max(0, Math.min(pages - 1, next));
    if (target === page) return;
    setDir(target > page ? 1 : -1);
    setPage(target);
  };
  const pages = 5;

  const finish = () => {
    setLeaving(true);
    window.setTimeout(onDone, 180);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' && page < pages - 1) go(page + 1);
      else if (e.key === 'ArrowLeft' && page > 0) go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page]);

  const installed = new Set(device?.tools || []);
  const pageTitle = (index: number) => {
    if (index === 0) return (<><span>{_t("欢迎来到")}</span><em>Pocket Agents</em></>);
    if (index === 1) return (<>{_t("准备你的")}<br />{_t("本机 Agent")}{' '}<i class="ob-check">✓</i></>);
    if (index === 2) return (<>{_t("连接你的手机")}</>);
    if (index === 3) return (<>{_t("在手机上看进度、")}<br />{_t("发消息")}</>);
    return (<>{_t("一切就绪，")}<br />{_t("开始使用吧")}{' '}<i class="ob-check">✓</i></>);
  };
  const pageNote = (index: number) => {
    if (index === 0) return _t("与电脑上的 AI 共事，更简单的方式。电脑上跑任务，手机上接着用。");
    if (index === 1) return _t("电脑上已经装好的 AI 会出现在左侧的对话列表里，不需要在手机上重新配置。");
    if (index === 2) return _t("按你所在的位置选一种连接方式，之后随时可以在设置里切换。");
    if (index === 3) return _t("扫码之后，电脑上的对话、终端和协作都会同步到手机。");
    return _t("本机 Agent 与连接方式都已就绪，现在可以进入工作台。");
  };

  return (
    <div class={`ob-screen${leaving ? ' leaving' : ''}`} role="dialog" aria-label={_t("新手引导")} aria-modal="true">
      <header class="ob-top">
        <span class="ob-brand">Pocket Agents</span>
        <button type="button" class="ob-skip" onClick={finish}>{_t("跳过引导")}</button>
      </header>

      <div key={page} class={`ob-body${dir > 0 ? ' go-next' : dir < 0 ? ' go-prev' : ''}`}>
        <div class="ob-left">
          {page > 0 ? (
            <button type="button" class="ob-back" onClick={() => go(page - 1)}>{_t("← 上一步")}</button>
          ) : <span class="ob-back ghost" aria-hidden="true">{_t("← 上一步")}</span>}
          <h1 class="ob-title">{pageTitle(page)}</h1>
          <p class="ob-note">{pageNote(page)}</p>

          {page === 0 && (
            <ul class="ob-points">
              <li><b>{_t("一个窗口看全部")}</b><span>{_t("Claude Code、Codex、DeepSeek Harness 和终端都在同一个工作台。")}</span></li>
              <li><b>{_t("手机接着用")}</b><span>{_t("离开电脑后，看进度、发消息、回答确认请求。")}</span></li>
              <li><b>{_t("对话留在原处")}</b><span>{_t("手机发的话进到电脑上原来那段对话里。")}</span></li>
            </ul>
          )}
          {page === 1 && (
            <ul class="ob-points">
              <li><b>{_t("已安装的自动启用")}</b><span>{_t("检测到本机工具后，直接出现在新对话和左侧列表里。")}</span></li>
              <li><b>{_t("可迁移")}</b><span>{_t("换一台电脑，装上 Pocket Agents 就能用同样的方式工作。")}</span></li>
            </ul>
          )}
          {page === 2 && (
            <ul class="ob-points">
              <li><b>{_t("同一 Wi-Fi：扫码直连")}</b><span>{_t("延迟最低，不需要账号或服务器。")}</span></li>
              <li><b>{_t("在外面：公网隧道或自建中转")}</b><span>{_t("电脑在校园网或公司内网时也能连上。")}</span></li>
            </ul>
          )}
          {page === 3 && (
            <ul class="ob-points">
              <li><b>{_t("看进度")}</b><span>{_t("哪个在运行、哪个在等你确认，一眼看到。")}</span></li>
              <li><b>{_t("发一句话")}</b><span>{_t("补充要求、改变方向，不用等回到电脑前。")}</span></li>
              <li><b>{_t("点一下确认")}</b><span>{_t("允许或拒绝，不用守着电脑。")}</span></li>
            </ul>
          )}

          <div class="ob-actions">
            <button type="button" class="ob-primary" onClick={() => (page === pages - 1 ? finish() : go(page + 1))}>
              {page === 0 ? _t("开始使用") : page === pages - 1 ? _t("进入工作台") : _t("下一步")} <span aria-hidden="true">→</span>
            </button>
            {page < pages - 1 && <button type="button" class="ob-secondary" onClick={finish}>{_t("跳过引导")}</button>}
          </div>
          <div class="ob-dots" aria-label={_tt`第 ${page + 1} 页，共 ${pages} 页`}>
            {Array.from({ length: pages }, (_, i) => <i key={i} class={i === page ? 'on' : ''} />)}
          </div>
        </div>

        <div class="ob-right" aria-hidden="true">
          {page === 0 && (
            <div class="ob-preview ob-window">
              <div class="ob-win-bar"><i /><i /><i /><span>Pocket Agents</span></div>
              <div class="ob-win-body">
                <div class="ob-win-side">
                  <span class="on">{_t("对话总览")}</span><span>{_t("并行看板")}</span><span>{_t("多 AI 协作")}</span><span>{_t("定时接力")}</span>
                </div>
                <div class="ob-win-main">
                  <div class="ob-row"><b>{_t("修复结算页的金额显示")}</b><small>{_t("Claude 桌面版 · 正在执行")}</small></div>
                  <div class="ob-row"><b>{_t("部署到测试环境")}</b><small>{_t("Codex · 等你确认")}</small></div>
                  <div class="ob-row"><b>{_t("整理第三章的参考文献")}</b><small>{_t("Codex 桌面版 · 已完成")}</small></div>
                  <div class="ob-row"><b>{_t("DSH：梳理调度算法")}</b><small>{_t("DeepSeek Harness · 已打开")}</small></div>
                </div>
              </div>
            </div>
          )}
          {page === 1 && (
            <div class="ob-tools">
              {TOOL_ROWS.map((t) => (
                <div key={t.id} class={`ob-tool${installed.has(t.id) ? ' ok' : ''}`}>
                  <div class="ob-tool-name"><b>{t.name}</b>{installed.has(t.id) ? <span>{_t("● 已安装")}</span> : <span class="off">{_t("未检测到")}</span>}</div>
                  <small>{t.note}</small>
                </div>
              ))}
              <div class="ob-hint">{_t("已安装的 Agent 默认启用；手机端不用再登录或配置。")}</div>
            </div>
          )}
          {page === 2 && (
            <div class="ob-modes">
              {MODES.map((m, i) => (
                <div key={m.title} class={`ob-mode${i === 0 ? ' on' : ''}`}>
                  <b>{m.title}</b><small>{m.note}</small>
                </div>
              ))}
            </div>
          )}
          {page === 3 && (
            <div class="ob-steps">
              {STEPS.map((s) => (
                <div key={s.n} class="ob-step"><i>{s.n}</i><div><b>{s.title}</b><small>{s.note}</small></div></div>
              ))}
            </div>
          )}
          {page === 4 && (
            <div class="ob-ready">
              <div class="ob-ready-mark">✓</div>
              <b>{_t("Pocket Agents 已就绪")}</b>
              <small>{_t("随时可以在设置里切换主题与连接方式。")}</small>
            </div>
          )}
        </div>
      </div>

      <footer class="ob-foot"><span>{page + 1} / {pages}</span></footer>
    </div>
  );
}