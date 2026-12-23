import { EN } from './en';

/**
 * UI language of the desktop console. Simplified Chinese is the default; English is opt-in from Settings.
 * Values are read once when the page loads; switching writes localStorage and reloads so that strings
 * defined at module scope (status maps, labels) are rebuilt in the new language too.
 */
export type Lang = 'zh' | 'en';

const LANG_KEY = 'rcli-lang';

function readLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

export const lang: Lang = readLang();

if (typeof document !== 'undefined') {
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
}

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang) {
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // only lasts as long as the page
  }
  try {
    document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
  } catch {
    // ignore
  }
  if (typeof location !== 'undefined') location.reload();
}

/** Plain UI string: the simplified-Chinese source is the dictionary key. */
export function _t(zh: string): string {
  if (lang !== 'en') return zh;
  const en = EN[zh];
  return en === undefined ? zh : en;
}

/** Template UI string: `_tt`在 ${x} 中继续` — the joined quasis (with {0}, {1}…) are the dictionary key. */
export function _tt(parts: TemplateStringsArray, ...values: unknown[]): string {
  const raw = () => {
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      out += parts[i];
      if (i < values.length) out += String(values[i] ?? '');
    }
    return out;
  };
  if (lang !== 'en') return raw();
  let key = '';
  for (let i = 0; i < parts.length; i++) {
    key += parts[i];
    if (i < parts.length - 1) key += '{' + i + '}';
  }
  const en = EN[key];
  if (en === undefined) return raw();
  return en.replace(/\{(\d+)\}/g, (_m, n) => String(values[Number(n)] ?? ''));
}
