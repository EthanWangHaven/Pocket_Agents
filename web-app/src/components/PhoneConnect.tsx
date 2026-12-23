import { useEffect, useState } from 'preact/hooks';
import { postDesktopMessage } from '../runtime/api';
import { _t, _tt, getLang } from '../runtime/i18n';

interface PairingRelay {
  name: string;
  url?: string;
  ms?: number;
  inUse?: boolean;
}

interface PairingState {
  mode: string;
  status: string;
  tone: string;
  address: string;
  password: string;
  hidden: boolean;
  qr: string;
  tunnelReady: boolean;
  tunnelBusy: boolean;
  tunnelPercent: number;
  tools: string;
  paused: boolean;
  publicRelays: PairingRelay[];
  ownRelays: PairingRelay[];
  diagnosis: string;
  diagnosisBad: boolean;
  computer: string;
}

type ModeId = 'lan' | 'tunnel' | 'public' | 'own';

const MODES: Array<{ id: ModeId; label: string }> = [
  { id: 'lan', label: '局域网' },
  { id: 'tunnel', label: '公网隧道' },
  { id: 'public', label: '公共中转' },
  { id: 'own', label: '自建中转' },
];

function webview(): any {
  try {
    return (window as any).chrome?.webview;
  } catch {
    return null;
  }
}

function hasBridge(): boolean {
  const w = webview();
  return typeof w?.postMessage === 'function' && typeof w?.addEventListener === 'function';
}

/** The host sends the current connection state in Chinese; the English UI keeps the common lines translated. */
function statusLabel(status: string): string {
  if (getLang() !== 'en' || !status) return status;
  let m = /^正在下载隧道程序 (\d+)%$/.exec(status);
  if (m) return `Downloading tunnel helper ${m[1]}%`;
  if (status === '正在启动…') return 'Starting…';
  if (status === '正在准备…') return 'Preparing…';
  if (status === '正在检查更新…') return 'Checking for updates…';
  let limited = /^Cloudflare 公共隧道临时限流（429），(\d+) 秒后自动重试/.exec(status);
  if (limited) return `Cloudflare is rate-limiting quick tunnels (429). Retrying in ${limited[1]}s — use Public relay or Self-hosted relay meanwhile.`;
  let wait = /^公网隧道暂时不可用，(\d+) 秒后自动重试/.exec(status);
  if (wait) return `Public tunnel temporarily unavailable — retrying in ${wait[1]}s (LAN direct still works).`;
  if (status.indexOf('局域网直连已就绪') === 0) return 'LAN direct is ready — scan with the phone app. Use Connection check if it does not connect.';
  if (status.indexOf('正在连接') === 0) return 'Connecting…';
  if (status.indexOf('已连上') === 0) return 'Connected — fixed address. Scan or enter it on your phone.';
  if (status.indexOf('尚未下载隧道程序') === 0) return 'The tunnel helper is not downloaded yet — click Download below.';
  if (status.indexOf('下载失败：') === 0) return 'Download failed: ' + status.slice(5);
  if (status.indexOf('正在检查“') === 0) return 'Checking relay…';
  return status;
}

type Props = { onToast?: (text: string, bad?: boolean) => void };

export function PhoneConnect({ onToast }: Props) {
  const bridge = hasBridge();
  const [pairing, setPairing] = useState<PairingState | null>(null);
  const [viewMode, setViewMode] = useState<ModeId | null>(null);
  const [copied, setCopied] = useState('');
  const [ownUrl, setOwnUrl] = useState('');
  const [ownPassword, setOwnPassword] = useState('');
  const [ownName, setOwnName] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    const w = webview();
    if (!w || typeof w.postMessage !== 'function' || typeof w.addEventListener !== 'function') return;
    const onMessage = (event: any) => {
      const data = event?.data;
      if (data && data.type === 'pairing' && data.pairing) setPairing(data.pairing as PairingState);
    };
    w.addEventListener('message', onMessage);
    postDesktopMessage('pairing:get');
    const timer = window.setInterval(() => postDesktopMessage('pairing:get'), 1500);
    return () => {
      window.clearInterval(timer);
      try { w.removeEventListener('message', onMessage); } catch { /* ignore */ }
    };
  }, []);

  const current: ModeId = pairing ? (pairing.mode === 'cloud' ? 'tunnel' : (pairing.mode as ModeId)) : 'lan';
  const active: ModeId = viewMode || current;
  useEffect(() => { setViewMode(null); }, [pairing?.mode]);

  const send = (msg: string) => {
    if (!postDesktopMessage(msg)) onToast?.(_t("请在电脑端应用里操作"), true);
  };

  const copy = async (text: string, said: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      onToast?.(said);
      window.setTimeout(() => setCopied((cur) => (cur === text ? '' : cur)), 1600);
    } catch {
      onToast?.(_t("复制失败，请手动选择复制"), true);
    }
  };

  const pickMode = (id: ModeId) => {
    if (id === 'lan' || id === 'tunnel') {
      setViewMode(null);
      send(`pairing:mode:${id}`);
      return;
    }
    setViewMode(id);
    if (id === 'public') send('pairing:refresh-public');
  };

  const connectPublic = (index: number) => {
    send(`pairing:public:${index}`);
  };

  const connectOwn = (index: number) => {
    send(`pairing:own:${index}`);
  };

  const removeOwn = (index: number, relay: PairingRelay) => {
    if (window.confirm(_tt`移除“${relay.name}”？仅删除本机保存的地址和密码，服务器上的中转不受影响。`)) {
      send(`pairing:own-remove:${index}`);
    }
  };

  const addOwn = () => {
    const url = ownUrl.trim();
    const password = ownPassword.trim();
    if (!/^https?:\/\//i.test(url)) {
      onToast?.(_t("地址需完整填写，以 https:// 开头，例如 https://cli.example.com 或 https://1.2.3.4:8443"), true);
      return;
    }
    if (!password) {
      onToast?.(_t("请填写中转的密码：在服务器上运行 sudo bash install.sh password 可以查看"), true);
      return;
    }
    setAdding(true);
    send('pairing:own-add:' + encodeURIComponent(JSON.stringify({ url, password, name: ownName.trim() })));
    setOwnPassword('');
    window.setTimeout(() => setAdding(false), 1200);
  };

  const changePassword = () => {
    if (window.confirm(_t("换密码后，已连接的手机需要重新扫码。继续吗？"))) send('pairing:new-password');
  };

  if (!bridge) {
    return (
      <section class="set-sec phone-connect">
        <h3>{_t("手机连接")}</h3>
        <p class="muted small">{_t("手机连接信息只在电脑端应用里可用。")}</p>
      </section>
    );
  }

  if (!pairing) {
    return (
      <section class="set-sec phone-connect">
        <h3>{_t("手机连接")}</h3>
        <p class="muted small">{_t("正在读取配对信息…")}</p>
      </section>
    );
  }

  const about = active === 'lan'
    ? _t("需手机与电脑能够互通。校园网可能隔离设备，代理和防火墙也可能影响；连接失败可点“连接诊断”。")
    : active === 'tunnel'
      ? _t("不需要服务器和账号，手机在任何网络都能连。退出程序或重启电脑后地址会变，手机需要重新扫码。")
      : active === 'public'
        ? (pairing.publicRelays.length > 0
          ? _t("地址固定，无需配置。选一条线路后点“连接”，连接成功之前当前连接方式保持不变。")
          : _t("暂时没有可用的公共中转。可以使用公网隧道，或在“自建中转”中添加自己的中转。"))
        : _t("使用自己的服务器中转，地址固定。填写地址和密码后保存并连接；连接成功之前当前连接方式保持不变。");

  return (
    <section class="set-sec phone-connect">
      <div class="pc-head">
        <div class="pc-head-copy">
          <h3>{_t("手机连接")}</h3>
          <p class="muted small">{_t("在手机 App 里点“扫码连接”，扫下面的二维码。")}</p>
        </div>
      </div>
      <span class={`pc-state is-${pairing.tone || 'busy'}`}>{statusLabel(pairing.status || _t("正在启动…"))}</span>

      <div class="pc-mode-bar">
        <span class="pc-cap">{_t("连接方式")}</span>
        <div class="pc-modes" role="group" aria-label={_t("连接方式")}>
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              class={active === m.id ? 'on' : ''}
              aria-pressed={active === m.id}
              data-mode={m.id}
              onClick={() => pickMode(m.id)}
            >
              {m.id === 'lan' ? _t("局域网") : m.id === 'tunnel' ? _t("公网隧道") : m.id === 'public' ? _t("公共中转") : _t("自建中转")}
            </button>
          ))}
        </div>
      </div>

      <div class="pc-grid">
        <div class="pc-qr-card">
          <div class="pc-qr">
            {pairing.qr ? <img src={pairing.qr} alt={_t("手机连接二维码")} /> : <span class="pc-qr-wait">{_t("正在准备…")}</span>}
          </div>
          <b>{_t("用手机 App 扫码")}</b>
          <span class="pc-qr-sub">{pairing.hidden ? _t("公共中转仅支持扫码连接") : _t("或在 App 里输入右边的地址和密码")}</span>
          <span class="pc-lock">{_t("请勿向他人提供地址和密码")}</span>
        </div>

        <div class="pc-way">
          <p class="pc-about">{about}</p>

          {active === 'tunnel' && !pairing.tunnelReady && (
            <div class="pc-tunnel">
              <button type="button" class="btn quiet small" disabled={pairing.tunnelBusy} onClick={() => send('pairing:tunnel')}>
                {pairing.tunnelBusy ? _tt`正在下载隧道程序 ${pairing.tunnelPercent}%` : _t("下载隧道程序（约 60 MB）")}
              </button>
              {pairing.tunnelBusy && (
                <span class="pc-bar"><i style={{ width: `${Math.max(0, Math.min(100, pairing.tunnelPercent))}%` }} /></span>
              )}
            </div>
          )}

          {active === 'public' && (
            <div class="pc-relays">
              <div class="pc-relays-head">
                <span>{_t("公共中转线路")}</span>
                <button type="button" class="link-btn" onClick={() => send('pairing:refresh-public')}>{_t("刷新线路")}</button>
              </div>
              {pairing.publicRelays.length === 0 ? (
                <p class="muted small">{_t("暂时没有可用的公共中转。")}</p>
              ) : pairing.publicRelays.map((r, i) => (
                <div class="pc-relay" key={`pub-${i}`}>
                  <span class="pc-relay-name">{r.name}</span>
                  {typeof r.ms === 'number' && r.ms !== -2 && <span class="pc-relay-ms">{r.ms >= 0 ? `${r.ms} ms` : _t("连不上")}</span>}
                  {r.inUse ? <span class="chip soft">{_t("使用中")}</span> : (
                    <button type="button" class="link-btn" onClick={() => connectPublic(i)}>{_t("连接")}</button>
                  )}
                </div>
              ))}
            </div>
          )}

          {active === 'own' && (
            <div class="pc-relays">
              {pairing.ownRelays.length === 0 ? (
                <p class="muted small">{_t("尚未添加中转。填写自己服务器上的中转地址和密码，保存并连接。")}</p>
              ) : pairing.ownRelays.map((r, i) => (
                <div class="pc-relay" key={`own-${i}`}>
                  <span class="pc-relay-name" title={r.url}>{r.name}</span>
                  <span class="pc-relay-url">{r.url}</span>
                  {r.inUse ? <span class="chip soft">{_t("使用中")}</span> : (
                    <button type="button" class="link-btn" onClick={() => connectOwn(i)}>{_t("连接")}</button>
                  )}
                  {!r.inUse && <button type="button" class="link-btn pc-remove" onClick={() => removeOwn(i, r)}>{_t("移除")}</button>}
                </div>
              ))}
              <div class="pc-add">
                <input class="pc-add-url" type="text" placeholder={_t("中转地址，如 https://cli.example.com")} aria-label={_t("中转地址")} value={ownUrl} onInput={(e) => setOwnUrl((e.target as HTMLInputElement).value)} />
                <div class="pc-add-row">
                  <input type="password" placeholder={_t("访问密码")} aria-label={_t("中转密码")} value={ownPassword} onInput={(e) => setOwnPassword((e.target as HTMLInputElement).value)} />
                  <input type="text" placeholder={_t("名称（可不填）")} aria-label={_t("中转名称")} value={ownName} onInput={(e) => setOwnName((e.target as HTMLInputElement).value)} />
                </div>
                <button type="button" class="btn primary small" disabled={adding} onClick={addOwn}>{_t("保存并连接")}</button>
              </div>
            </div>
          )}

          <div class="pc-field">
            <label>{_t("地址")}</label>
            <div class="pc-input-row">
              <input
                readOnly
                value={pairing.hidden ? _t("不显示，请用手机扫码连接") : (pairing.address || '—')}
                onFocus={(e) => (e.target as HTMLInputElement).select()}
              />
              <button type="button" class="btn quiet small" disabled={pairing.hidden || !pairing.address}
                onClick={() => copy(pairing.address, _t("已复制连接地址"))}>
                {copied === pairing.address ? _t("已复制") : _t("复制")}
              </button>
            </div>
          </div>
          <div class="pc-field">
            <label>{_t("密码")}</label>
            <div class="pc-input-row">
              <input
                readOnly
                value={pairing.hidden ? _t("不显示，请用手机扫码连接") : (pairing.password || '—')}
                onFocus={(e) => (e.target as HTMLInputElement).select()}
              />
              <button type="button" class="btn quiet small" disabled={pairing.hidden || !pairing.password}
                onClick={() => copy(pairing.password, _t("已复制密码"))}>
                {copied === pairing.password ? _t("已复制") : _t("复制")}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="row-btns pc-actions">
        <button type="button" class="btn quiet small" onClick={() => send('pairing:reconnect')}>{_t("重新连接")}</button>
        {(pairing.mode === 'lan' || pairing.mode === 'cloud') && (
          <button type="button" class="btn quiet small" onClick={changePassword}>{_t("换一个密码")}</button>
        )}
        <button type="button" class="btn quiet small" onClick={() => send('pairing:diagnose')}>{_t("连接诊断")}</button>
        {pairing.tools && <span class="pc-tools">{getLang() === 'en' ? pairing.tools.replace(' 已连接', ' connected') : pairing.tools}</span>}
        {pairing.paused && <span class="pc-paused">{_t("已暂停手机访问")}</span>}
      </div>

      {pairing.diagnosis && <pre class={`pc-diagnosis${pairing.diagnosisBad ? ' bad' : ''}`}>{pairing.diagnosis}</pre>}

      <p class="muted small pc-foot">{_t("手机只能在“项目”中添加的文件夹内启动终端；终端启动后拥有与本机操作相同的权限，可以访问整台电脑。")}</p>
    </section>
  );
}
