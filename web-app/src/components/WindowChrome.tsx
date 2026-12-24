import { useEffect, useState } from 'preact/hooks';
import { postDesktopMessage } from '../runtime/api';
import { _t } from '../runtime/i18n';

/** The page is inside the Windows desktop console (WebView2 has the host bridge); false in a plain browser. */
function insideDesktopShell(): boolean {
  try {
    return typeof (window as any).chrome?.webview?.postMessage === 'function';
  } catch {
    return false;
  }
}

/** Regions where pressing the empty part of a header drags the frameless window (like a title bar). */
const DRAG_ZONES = '.win-drag, .home-head, .board-head, .thread-head, .new-head-row, .fpreview-head, .ob-top, .side-brand-row';
const INTERACTIVE = 'button, a, input, textarea, select, label, [role="button"], [role="tab"], [contenteditable="true"], .col-grip, .as-tab, .seg, .chip';

type Props = {
  /** Fixed strip over full-screen screens that are not inside the workspace shell (onboarding, login, boot). */
  overlay?: boolean;
};

/**
 * Window chrome of the frameless desktop console: an empty drag area and minimize / maximize / close buttons.
 * The native Windows title bar is gone (DesktopConsole is borderless); this bar talks to it over the WebView2 bridge.
 */
export function WindowChrome({ overlay }: Props) {
  const [desktop] = useState(insideDesktopShell);
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!desktop) return;
    const root = document.documentElement;
    root.classList.add('pa-desktop');
    (window as any).__paWindowState = (on: boolean) => setMaximized(!!on);
    postDesktopMessage('win:state');

    let lastDragAt = 0;
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const target = e.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest(INTERACTIVE)) return;
      if (!target.closest(DRAG_ZONES)) return;
      e.preventDefault();
      const now = Date.now();
      if (now - lastDragAt < 450) {
        lastDragAt = 0;
        postDesktopMessage('win:max');
        return;
      }
      lastDragAt = now;
      postDesktopMessage('win:drag');
    };
    document.addEventListener('mousedown', onMouseDown, true);

    return () => {
      document.removeEventListener('mousedown', onMouseDown, true);
      if ((window as any).__paWindowState) delete (window as any).__paWindowState;
      root.classList.remove('pa-desktop');
    };
  }, [desktop]);

  if (!desktop) return null;


  return (
    <div class={`win-bar${overlay ? ' win-bar-overlay' : ''}`} role="toolbar" aria-label={_t("窗口控制")}>
      <div class="win-drag" title={_t("拖动窗口；双击可最大化或还原")} />
      <div class="win-acts">
        <button type="button" class="win-btn" title={_t("最小化")} aria-label={_t("最小化")} onClick={() => postDesktopMessage('win:min')}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6h7.6" /></svg>
        </button>
        <button type="button" class="win-btn" title={maximized ? _t("向下还原") : _t("最大化")} aria-label={maximized ? _t("向下还原") : _t("最大化")} onClick={() => postDesktopMessage('win:max')}>
          {maximized ? (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <rect x="2.2" y="4.1" width="5.9" height="5.9" rx="1.1" />
              <path d="M4.2 4.1V3a1.1 1.1 0 0 1 1.1-1.1h3.5A1.1 1.1 0 0 1 9.9 3v3.5A1.1 1.1 0 0 1 8.8 7.6H8" />
            </svg>
          ) : (
            <svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.3" /></svg>
          )}
        </button>
        <button type="button" class="win-btn win-close" title={_t("关闭")} aria-label={_t("关闭")} onClick={() => postDesktopMessage('win:close')}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.6 2.6l6.8 6.8M9.4 2.6L2.6 9.4" /></svg>
        </button>
      </div>
    </div>
  );
}
