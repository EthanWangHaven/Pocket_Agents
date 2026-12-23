import { useMemo, useState } from 'preact/hooks';
import type { DeviceInfo } from '../runtime/types';
import { postDesktopMessage } from '../runtime/api';
import { Dialog } from './Dialog';
import { _t } from '../runtime/i18n';

type PreferredMode = 'lan' | 'tunnel' | 'own';
type ComputerNetwork = 'lan' | 'public';
type PhoneNetwork = 'lan' | 'public';

interface Props {
  device: DeviceInfo | null;
  onToast?: (text: string, bad?: boolean) => void;
  onClose: () => void;
}

const MODE_KEY = 'rcli-connect-mode-v1';
const SCENARIO_KEY = 'rcli-connect-scenario-v1';
const ROUTE_NAMES: Record<string, string> = {
  lan: _t("局域网"),
  tailscale: 'Tailscale',
  tunnel: _t("公网隧道"),
  own: _t("自建中转"),
  public: _t("公共中转"),
};

const MODES: Array<{ id: PreferredMode; title: string; tag: string; desc: string }> = [
  {
    id: 'lan',
    title: _t("局域网直连"),
    tag: _t("同一网络"),
    desc: _t("手机和电脑在同一个 Wi-Fi / 内网时直接连接，不经过中转服务器。"),
  },
  {
    id: 'tunnel',
    title: _t("公网隧道"),
    tag: _t("无需服务器"),
    desc: _t("电脑主动连到 Cloudflare，手机从外面扫码。适合先跑起来；电脑或程序重启后地址会变化。"),
  },
  {
    id: 'own',
    title: _t("自建中转"),
    tag: _t("固定地址"),
    desc: _t("在 VPS 或自己的 Linux 服务器上运行 relay，地址固定。需要 HTTPS 和访问密码。"),
  },
];

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The preference is only needed for this page when storage is unavailable.
  }
}

function initialMode(device: DeviceInfo | null): PreferredMode {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === 'lan' || saved === 'tunnel' || saved === 'own') return saved;
  } catch {
    // fall back to the wired route below
  }
  const kinds = new Set((device?.routes || []).map((r) => r.kind));
  if (kinds.has('tunnel')) return 'tunnel';
  if (kinds.has('own') || kinds.has('public')) return 'own';
  if (kinds.has('lan') || kinds.has('tailscale')) return 'lan';
  return 'tunnel';
}

function initialScenario(): { computer: ComputerNetwork; phone: PhoneNetwork } {
  const saved = readStored<string>(SCENARIO_KEY, ['lan-public', 'lan-lan', 'public-public', 'public-lan'], 'lan-public');
  const [computer, phone] = saved.split('-') as [ComputerNetwork, PhoneNetwork];
  return { computer, phone };
}

export function ConnectionModeDialog({ device, onToast, onClose }: Props) {
  const [mode, setMode] = useState<PreferredMode>(() => initialMode(device));
  const [scenario, setScenario] = useState(initialScenario);
  const canControl = typeof (window as any).chrome?.webview?.postMessage === 'function';
  const chooseScenario = (next: { computer: ComputerNetwork; phone: PhoneNetwork }) => {
    setScenario(next);
    if (next.computer === 'lan' && next.phone === 'lan') setMode('lan');
    else if (next.phone === 'public') setMode((current) => current === 'lan' ? 'tunnel' : current);
  };

  const advice = useMemo(() => {
    if (scenario.computer === 'lan' && scenario.phone === 'lan') {
      return {
        tone: 'good',
        badge: _t("最快"),
        title: _t("局域网直连"),
        body: _t("电脑和手机在同一个可信网络里时，直接走局域网，不经过公网，也不需要额外服务器。"),
        steps: [_t("电脑端选择“局域网”并连接"), _t("手机连接同一个 Wi-Fi / 内网"), _t("重新扫描电脑端二维码")],
      };
    }
    if (scenario.computer === 'lan' && scenario.phone === 'public') {
      return {
        tone: 'warn',
        badge: _t("最常用"),
        title: _t("公网隧道，或自建中转"),
        body: _t("电脑在校园网/公司内网，手机在外面。电脑没有公网入口，所以需要电脑主动向外建立连接。"),
        steps: [_t("临时使用：选“公网隧道”，手机扫码"), _t("固定地址：在 VPS 配好 relay，再选“自建中转”")],
      };
    }
    if (scenario.computer === 'public' && scenario.phone === 'lan') {
      return {
        tone: 'neutral',
        badge: _t("看出口"),
        title: _t("局域网 / 自建中转"),
        body: _t("手机在局域网内时可先试局域网；手机离开后，选公网隧道或固定地址的自建中转。"),
        steps: [_t("手机在同一内网：使用“局域网”"), _t("手机离开内网后：配“自建中转”或临时开“公网隧道”")],
      };
    }
    return {
      tone: 'neutral',
      badge: _t("固定优先"),
      title: _t("自建中转"),
      body: _t("电脑和手机都不在同一个局域网时，优先让一台有公网入口的服务器跑 relay；只想临时使用可以选公网隧道。"),
      steps: [_t("在 VPS / 自己的 Linux 服务器上运行 relay 并配置 HTTPS"), _t("电脑端“自建中转”填写地址和密码"), _t("手机扫码连接")],
    };
  }, [scenario]);

  const apply = () => {
    saveStored(MODE_KEY, mode);
    saveStored(SCENARIO_KEY, `${scenario.computer}-${scenario.phone}`);
    if (!canControl) {
      onToast?.(_t("请在电脑端总控台里应用连接模式"), true);
      return;
    }
    postDesktopMessage(`connect-mode:${mode}`);
    if (mode === 'lan') onToast?.(_t("已切到局域网直连，正在重新连接…"));
    else if (mode === 'tunnel') onToast?.(_t("已切到公网隧道，正在重新连接…"));
    else onToast?.(_t("已切到自建中转，请在电脑端添加或选择中转"));
    onClose();
  };

  const routes = (device?.routes || []).slice(0, 3);

  return (
    <Dialog
      title={_t("连接模式")}
      wide
      onClose={onClose}
      foot={
        <>
          <span class="conn-foot-hint">{_t("只会在电脑端切换连接方式，不会改动手机设置。")}</span>
          <span class="grow" />
          <button type="button" class="btn quiet" onClick={onClose}>{_t("取消")}</button>
          <button type="button" class="btn primary" onClick={apply}>{mode === 'lan' ? _t("应用局域网直连") : mode === 'tunnel' ? _t("应用公网隧道") : _t("应用自建中转")}</button>
        </>
      }
    >
      <section class="conn-intro">
        <div>
          <strong>{_t("先选现在的情况，再看推荐配置")}</strong>
          <p>{_t("你后面大概率是：电脑留在学校，手机带出校园网。先选“电脑在局域网 + 手机在公网”，再按下面的参考配置。")}</p>
        </div>
        <span class="conn-safe">{_t("电脑端切换")}</span>
      </section>

      <section class="set-sec">
        <h3>{_t("手机和电脑在哪")}</h3>
        <div class="conn-scenario-grid">
          <div class="conn-scenario-row">
            <span class="conn-scenario-label">{_t("电脑")}</span>
            <div class="seg" role="group" aria-label={_t("电脑所在网络")}>
              <button type="button" class={scenario.computer === 'lan' ? 'on' : ''} aria-pressed={scenario.computer === 'lan'} onClick={() => chooseScenario({ ...scenario, computer: 'lan' })}>{_t("局域网 / 内网")}</button>
              <button type="button" class={scenario.computer === 'public' ? 'on' : ''} aria-pressed={scenario.computer === 'public'} onClick={() => chooseScenario({ ...scenario, computer: 'public' })}>{_t("公网")}</button>
            </div>
          </div>
          <div class="conn-scenario-row">
            <span class="conn-scenario-label">{_t("手机")}</span>
            <div class="seg" role="group" aria-label={_t("手机所在网络")}>
              <button type="button" class={scenario.phone === 'lan' ? 'on' : ''} aria-pressed={scenario.phone === 'lan'} onClick={() => chooseScenario({ ...scenario, phone: 'lan' })}>{_t("同一个局域网")}</button>
              <button type="button" class={scenario.phone === 'public' ? 'on' : ''} aria-pressed={scenario.phone === 'public'} onClick={() => chooseScenario({ ...scenario, phone: 'public' })}>{_t("外网 / 移动网络")}</button>
            </div>
          </div>
        </div>
      </section>

      <section class={`conn-advice is-${advice.tone}`} aria-live="polite">
        <div class="conn-advice-head">
          <span class="conn-advice-badge">{advice.badge}</span>
          <h3>{advice.title}</h3>
        </div>
        <p>{advice.body}</p>
        <ol class="conn-steps">
          {advice.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>

      <section class="set-sec">
        <h3>{_t("选择连接模式")}</h3>
        <div class="conn-mode-grid">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              class={`conn-mode-card${mode === item.id ? ' on' : ''}`}
              aria-pressed={mode === item.id}
              onClick={() => setMode(item.id)}
            >
              <span class="conn-mode-top">
                <strong>{item.title}</strong>
                <span class="chip soft">{item.tag}</span>
              </span>
              <span class="conn-mode-desc">{item.desc}</span>
            </button>
          ))}
        </div>
      </section>

      <section class="conn-reference">
        <div class="conn-reference-head">
          <h3>{mode === 'lan' ? _t("局域网直连的配置参考") : mode === 'tunnel' ? _t("公网隧道的配置参考") : _t("自建中转的配置参考")}</h3>
          <span class="conn-reference-k">{mode === 'lan' ? _t("同一网络内直连") : _t("电脑主动连接")}</span>
        </div>
        {mode === 'lan' ? (
          <>
            <div class="conn-diagram">{_t("手机")}{' '}<b>—</b> {_t("同一个 Wi-Fi / 内网")}{' '}<b>—</b> {_t("这台电脑")}</div>
            <ol class="conn-steps">
              <li>{_t("电脑端选择“局域网”并连接。")}</li>
              <li>{_t("手机连接同一个 Wi-Fi / 内网，扫描电脑端二维码。")}</li>
              <li>{_t("这条线路不经过公网隧道或中转服务器。")}</li>
            </ol>
            {(scenario.computer !== 'lan' || scenario.phone !== 'lan') && (
              <p class="conn-tip is-warn">{_t("当前上方不是“同一局域网”场景。局域网直连只在这个网络里有效，手机离开后请改选公网隧道或自建中转。")}</p>
            )}
          </>
        ) : mode === 'tunnel' ? (
          <>
            <div class="conn-diagram">{_t("手机（任意网络）")}{' '}<b>→</b> {_t("临时 HTTPS 地址")}{' '}<b>→</b> {_t("这台电脑")}</div>
            <ol class="conn-steps">
              <li>{_t("电脑端打开 Pocket Agents，进入“连接”页，选择“公网隧道”。")}</li>
              <li>{_t("第一次点击“下载隧道程序”，等待生成")}{' '}<code>https://….trycloudflare.com</code> {_t("地址。")}</li>
              <li>{_t("手机 Pocket Agents 扫描电脑端二维码；手机切到 4G/5G 测试一次。")}</li>
              <li>{_t("电脑保持开机、不要睡眠；电脑或程序重启后地址变化，需要重新扫码。")}</li>
            </ol>
            <p class="conn-tip">{_t("适合先验证和临时使用。公司电脑使用前请确认公司允许 Cloudflare Tunnel。")}</p>
          </>
        ) : (
          <>
            <div class="conn-diagram">{_t("手机（任意网络）")}{' '}<b>→</b> HTTPS relay <b>←</b> {_t("这台电脑")}</div>
            <pre class="conn-code">{_t("# 在 VPS / 自己的 Linux 服务器上\nsudo bash relay/install.sh\n# 配好 HTTPS 后，在电脑端“自建中转”填写：\nhttps://relay.example.com")}</pre>
            <ol class="conn-steps">
              <li>{_t("准备一台有公网入口的服务器；延迟低、长期开机最好。")}</li>
              <li>{_t("服务器安装 relay，并用 Caddy / Nginx 提供 HTTPS。")}</li>
              <li>{_t("电脑端“自建中转”添加地址和访问密码，然后手机扫码。")}</li>
            </ol>
            <p class="conn-tip">{_t("这是固定地址方案。一个普通私有 relay 默认对应一台电脑；多台电脑可用 --public --key 或分开部署。")}</p>
          </>
        )}
      </section>

      {routes.length > 0 && (
        <section class="conn-current">
          <h3>{_t("电脑端当前上报的线路")}</h3>
          <div class="routes">
            {routes.map((route) => (
              <div key={route.url} class="route">
                <span class="chip soft">{ROUTE_NAMES[route.kind] || route.kind}</span>
                <code title={route.url}>{route.url}</code>
              </div>
            ))}
          </div>
        </section>
      )}
    </Dialog>
  );
}
