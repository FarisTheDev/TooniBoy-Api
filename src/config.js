/**
 * Central configuration. Everything can be overridden via environment
 * variables so the same code works locally, on a VPS, or on a serverless host.
 */

const envNum = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const envBool = (name, fallback = false) => {
  if (process.env[name] === undefined) return fallback;
  return /^(?:1|true|yes|on)$/i.test(process.env[name]);
};

export const BASE_URL = (process.env.BASE_URL || 'https://tooniboy.xyz').replace(/\/+$/, '');

/**
 * Supported upstream sites. `tooniboy` honours BASE_URL (for custom mirrors),
 * while additional sites are selectable per request via `?site=<id|host|url>`
 * or the `x-site` header without restarting the API.
 */
export const SITES = Object.freeze({
  tooniboy: {
    id: 'tooniboy',
    name: 'Tooniboy',
    baseUrl: 'https://tooniboy.xyz',
    aliases: ['tooniboy', 'tooniboy.xyz'],
    homePath: '/home',
    homeFallbackPath: '/',
    searchPath: (query, page = 1) => (page > 1
      ? `/s?q=${encodeURIComponent(query)}&page=${page}`
      : `/s?q=${encodeURIComponent(query)}`),
    titleSuffix: /(?:\||–|—|-)\s*(?:tooniboy|toonstream).*$/i,
  },
  animesalt: {
    id: 'animesalt',
    name: 'Anime Salt',
    baseUrl: 'https://animesalt.cx',
    aliases: ['animesalt', 'animesalt.cx', 'www.animesalt.cx'],
    homePath: '/',
    homeFallbackPath: '/',
    searchPath: (query, page = 1) => `/?s=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ''}`,
    titleSuffix: /(?:\||–|—|-)\s*anime\s*salt.*$/i,
  },
});

export const DEFAULT_SITE = (() => {
  const match = Object.values(SITES).find(site => site.baseUrl === BASE_URL
    || site.aliases.some(alias => alias === BASE_URL.replace(/^https?:\/\//i, '').replace(/\/+$/, '')));
  return match?.id || 'tooniboy';
})();

/** Resolve a `site` selector (id, hostname, or full URL) to a site profile. */
export function resolveSite(input = '', fallback = DEFAULT_SITE) {
  const raw = String(input || '').trim().toLowerCase().replace(/\/+$/, '');
  if (!raw) return { ...(SITES[fallback] || SITES.tooniboy), baseUrl: BASE_URL };
  const normalized = raw.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
  for (const site of Object.values(SITES)) {
    if (site.id === normalized || site.aliases.some(alias => alias.replace(/^www\./, '') === normalized)) {
      return { ...site, baseUrl: site.id === 'tooniboy' ? BASE_URL : site.baseUrl };
    }
  }
  // Custom upstream mirror (including local mock servers in tests).
  if (/^(?:\d{1,3}(?:\.\d{1,3}){3}|localhost|\[::1\]|(?:[\w-]+\.)+[a-z]{2,})(?::\d+)?$/.test(normalized)) {
    const baseUrl = (/^https?:\/\//i.test(raw) ? raw : `https://${normalized}`).replace(/\/+$/, '');
    return {
      id: normalized,
      name: normalized,
      baseUrl,
      aliases: [normalized],
      homePath: '/',
      homeFallbackPath: '/',
      searchPath: (query, page = 1) => `/?s=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ''}`,
      titleSuffix: /(?:\||–|—|-)\s*(?:tooniboy|toonstream|anime\s*salt).*$/i,
    };
  }
  return { ...(SITES[fallback] || SITES.tooniboy), baseUrl: BASE_URL };
}
export const HOST = process.env.HOST || '0.0.0.0';
export const PORT = envNum('PORT', 3000);
export const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');

export const TIMEOUT_MS = envNum('TIMEOUT_MS', 20_000);
export const EMBED_TIMEOUT_MS = envNum('EMBED_TIMEOUT_MS', 12_000);
export const STREAM_TIMEOUT_MS = envNum('STREAM_TIMEOUT_MS', 25_000);
export const RESOLVE_CONCURRENCY = envNum('CONCURRENCY', 6);
export const CACHE_TTL_MS = envNum('CACHE_TTL_MS', 300_000);
export const MAX_RETRIES = envNum('MAX_RETRIES', 2);
export const MAX_EMBED_HOPS = envNum('MAX_EMBED_HOPS', 4);

export const HTTP_PROXY = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || '';
export const FLARESOLVERR_URL = (process.env.FLARESOLVERR_URL || '').replace(/\/+$/, '');
export const FLARESOLVERR_TIMEOUT_MS = envNum('FLARESOLVERR_TIMEOUT_MS', 45_000);
export const BROWSER_FALLBACK = envBool('BROWSER_FALLBACK', false);
export const BROWSER_PATH = process.env.PLAYWRIGHT_CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || '';
export const BROWSER_HEADLESS = envBool('BROWSER_HEADLESS', true);
export const BROWSER_PROFILE_DIR = process.env.BROWSER_PROFILE_DIR || '';
export const BROWSER_CHALLENGE_WAIT_MS = envNum('BROWSER_CHALLENGE_WAIT_MS', 15000);

export const DEFAULT_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
];

export const USER_AGENTS = process.env.USER_AGENTS
  ? process.env.USER_AGENTS.split(',').map(s => s.trim()).filter(Boolean)
  : DEFAULT_USER_AGENTS;
export const BROWSER_USER_AGENT = process.env.BROWSER_USER_AGENT || USER_AGENTS[0];

/** Frames/chrome that are never video players. */
export const IFRAME_DENY_RE = /(?:facebook\.com\/plugins|platform\.twitter|recaptcha|google\.com\/(?:maps|recaptcha)|gravatar|disqus|doubleclick|googletagmanager|addthis|sharethis|youtube\.com\/embed\/about:blank)/i;

/** File hosts that only show a download page (kept selectable, ranked last). */
export const DOWNLOAD_HOST_RE = /(?:filesforever|filesunny|vidmoly(?:\.me)?\/dl|openx\.xyz|blakiteapi|doodstream|dood\.li|streamtape|mixdrop)/i;

/** Hosts that are known to serve download pages rather than embeddable players. */
export const KNOWN_DEPRIORITIZED_HOSTS = Object.freeze([
  'filesforever.link',
  'download.openx.xyz',
  'blakiteapi.xyz',
]);

/**
 * Download-link → player-link conversion rules. The site's "Download" buttons
 * often point at a file host's download page; these hosts expose the same file
 * as an embeddable player under a different path. Each rule produces candidate
 * player URLs that are probed in order — the first one that yields real media
 * wins, and the original link always remains available as a fallback.
 *
 * Extra rules can be supplied as JSON in PLAYER_RULES_JSON.
 */
export const PLAYER_RULES = [
  {
    name: 'ruby',
    match: /^https?:\/\/([^/]+\.)?rubystm\.com\/d\/([^/?#]+)/i,
    candidates: url => {
      const m = url.match(/^https?:\/\/([^/]+\.)?rubystm\.com\/d\/([^/?#]+)/i);
      const id = m[2].replace(/\.html$/i, '');
      return m ? [`https://${m[1] || ''}rubystm.com/e/${id}.html`, `https://${m[1] || ''}rubystm.com/${id}.html`] : [];
    },
  },
  {
    name: 'vidmoly',
    match: /^https?:\/\/([^/]+\.)?vidmoly\.(me|to|net)\/dl\/([^/?#]+)/i,
    candidates: url => {
      const m = url.match(/^https?:\/\/([^/]+\.)?vidmoly\.(me|to|net)\/dl\/([^/?#]+)/i);
      return m ? [`https://${m[1] || ''}vidmoly.${m[2]}/e/${m[3]}`] : [];
    },
  },
  {
    name: 'filesforever',
    match: /^https?:\/\/([^/]+\.)?filesforever\.link\/file\/([^/?#]+)/i,
    candidates: url => {
      const m = url.match(/^https?:\/\/([^/]+\.)?filesforever\.link\/file\/([^/?#]+)/i);
      return m
        ? [
            `https://${m[1] || ''}filesforever.link/embed/${m[2]}`,
            `https://${m[1] || ''}filesforever.link/e/${m[2]}`,
          ]
        : [];
    },
  },
  {
    name: 'openx',
    match: /^https?:\/\/download\.openx\.xyz\/\?v=([^&#]+)/i,
    candidates: url => {
      const m = url.match(/^https?:\/\/download\.openx\.xyz\/\?v=([^&#]+)/i);
      return m ? [`https://openx.xyz/embed/${m[1]}`, `https://download.openx.xyz/embed/?v=${m[1]}`] : [];
    },
  },
];

try {
  if (process.env.PLAYER_RULES_JSON) {
    const extra = JSON.parse(process.env.PLAYER_RULES_JSON);
    if (Array.isArray(extra)) {
      for (const rule of extra) {
        if (rule?.match && Array.isArray(rule.candidates)) {
          PLAYER_RULES.push({
            name: rule.name || 'custom',
            match: new RegExp(rule.match, 'i'),
            candidates: url => rule.candidates.map(tpl => tpl.replace('$1', url)),
          });
        }
      }
    }
  }
} catch {
  // Ignore malformed optional rules.
}
