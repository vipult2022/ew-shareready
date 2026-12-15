/**
 * Site settings from the DA config (da.live/config#/{org}/{site}), sheet "__NAME__":
 *
 *   key | value
 *   worker-url     https URL of the worker (required for live data)
 *   block          optional block name to wrap inserted content in, e.g. "Cards"
 *   heading-level  2-6 (default 3)
 *   link-text      text of the inserted link (default "Read more")
 *
 * Any setting can also be given in the plugin URL, e.g. __NAME__.html?heading-level=2,
 * except worker-url, which the URL may set only when the panel runs on localhost: the panel
 * sends the author's IMS token to the worker, so a link must never choose where it goes.
 * With no config the panel shows a setup screen and a "Try with sample data" button.
 */

export const DA_ADMIN = 'https://admin.da.live';
export const AEM_API = 'https://api.aem.live';
export const SHEET = '__NAME__';
export const SETTINGS = ['worker-url', 'block', 'heading-level', 'link-text'];

export const DEFAULTS = {
  block: '',
  'heading-level': '3',
  'link-text': 'Read more',
};

const BLOCK_NAME = /^[a-z][a-z0-9 ,()-]{0,60}$/i;

function sheet(json, name) {
  if (!json || typeof json !== 'object') return [];
  if (Array.isArray(json[name])) return json[name];
  if (Array.isArray(json[name]?.data)) return json[name].data;
  return [];
}

function pick(row, name) {
  const key = Object.keys(row || {}).find((k) => k.trim().toLowerCase() === name);
  return key === undefined ? '' : String(row[key] ?? '').trim();
}

/** The DA document path: "/" is "/index", ".html" is dropped. */
export function docPath(path) {
  const clean = String(path || '/').replace(/\.html$/, '');
  return clean.endsWith('/') ? `${clean}index` : clean;
}

export const isLocalHost = (host) => /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(String(host || ''));

/** Origins allowed to post a fresh IMS token: da.live (EW) and a local da.live for development. */
export const isEditorOrigin = (origin) => /^(https:\/\/([a-z0-9-]+\.)*da\.live|http:\/\/localhost(:\d+)?)$/.test(String(origin || ''));

/**
 * Defaults, then the site sheet, then URL params. Invalid values fall back to defaults.
 * `host` is the panel's own hostname (window.location.hostname).
 */
export function parseSettings(json, search = '', host = '') {
  const out = { ...DEFAULTS };
  sheet(json, SHEET).forEach((row) => {
    const key = pick(row, 'key').toLowerCase();
    const value = pick(row, 'value');
    if (SETTINGS.includes(key) && value) out[key] = value;
  });
  const params = new URLSearchParams(search);
  SETTINGS.forEach((key) => {
    if (key === 'worker-url' && !isLocalHost(host)) return;
    if (params.get(key)) out[key] = params.get(key).trim();
  });
  const worker = out['worker-url'];
  if (worker && /^(https:\/\/|http:\/\/localhost(:\d+)?(\/|$))/.test(worker)) {
    out['worker-url'] = worker.replace(/\/+$/, '');
  } else delete out['worker-url'];
  if (!/^[2-6]$/.test(out['heading-level'])) out['heading-level'] = DEFAULTS['heading-level'];
  if (out.block && !BLOCK_NAME.test(out.block)) out.block = '';
  return out;
}

/** The multi-sheet site config, from DA or the newer AEM config API. null when unreadable. */
export async function loadSiteConfig(token, { org, repo }, fetchImpl = fetch) {
  const urls = [
    `${DA_ADMIN}/config/${org}/${repo}/`,
    `${AEM_API}/${org}/sites/${repo}/config/editor/da.json`,
  ];
  for (let i = 0; i < urls.length; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const resp = await fetchImpl(urls[i], {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      // eslint-disable-next-line no-await-in-loop
      if (resp.ok) return await resp.json();
    } catch {
      // Try the next one.
    }
  }
  return null;
}
