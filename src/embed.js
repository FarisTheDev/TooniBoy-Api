/**
 * Embed / player resolution engine.
 *
 * Third-party hosts wrap streams in interstitial pages: lazy iframes, nested
 * iframes, JS redirects, packed JW Player configs, JSON stream APIs, or
 * download pages whose playable sibling lives at a different path. This module
 * walks the chain with browser-faithful headers, a persistent cookie jar and a
 * Referer chain, and tries known player-path equivalents of download links.
 */

import {
  BROWSER_FALLBACK, EMBED_TIMEOUT_MS, IFRAME_DENY_RE,
  MAX_EMBED_HOPS, PLAYER_RULES, TIMEOUT_MS,
} from './config.js';
import { solveWithBrowser } from './browser.js';
import { absolutizeUrl, cleanText } from './html.js';
import { buildRequestHeaders, fetchWithWalls, CookieJar } from './http.js';

const MEDIA_URL_RE = /\.(?:mp4|m3u8|mkv|webm|mov|m4v)(?:$|[?#])|\/(?:hls|stream|manifest|playlist)\/[^?#]*\.(?:ts|m4s|aac)(?:$|[?#])/i;
const STREAM_HINT_RE = /(?:manifest|hls|playlist|\.m3u8)/i;
const PLACEHOLDER_MEDIA_RE = /(?:example\.com|\.js(?:$|[?#])|\.css(?:$|[?#])|google-analytics|doubleclick)/i;
const DEAD_PAGE_RE = /video (?:is )?(?:unavailable|expired|removed|deleted)|no longer here|may have expired|(?:domain|site|video)[\s\S]{0,80}for sale|has been (?:deleted|removed)|content (?:deleted|unavailable)|file (?:was )?(?:deleted|removed)/i;
const IFRAME_SRC_ATTRS = ['src', 'data-src', 'data-lazy-src', 'data-embed', 'data-original', 'data-url'];
const PLAYER_API_KEYS = [
  'streamingurl', 'video_url', 'videourl', 'stream_url', 'streamurl', 'file', 'url',
  'src', 'source', 'hls', 'm3u8', 'playlist', 'videosource', 'downloadlinks', 'videosources',
];

export function looksLikeMedia(url) {
  return MEDIA_URL_RE.test(String(url ?? ''));
}

/**
 * Anime Salt (Torofilm) packs its multi-language Abyss feeds into a base64
 * JSON `data=` query on `player.php`. Decode it into individual player links
 * so no language is silently collapsed into a single "Animesalt" server.
 */
export function decodePlayerPhpData(url, base = '') {
  try {
    const parsed = new URL(url, base || undefined);
    if (!/\/player\.php$/i.test(parsed.pathname)) return [];
    let raw = parsed.searchParams.get('data') || '';
    if (!raw) return [];
    if (/%[0-9a-f]{2}/i.test(raw)) {
      try { raw = decodeURIComponent(raw); } catch { /* keep */ }
    }
    const json = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    const entries = Array.isArray(json) ? json
      : Array.isArray(json?.links) ? json.links
        : Array.isArray(json?.sources) ? json.sources : [];
    return entries.map(entry => {
      if (typeof entry === 'string') {
        const link = absolutizeUrl(entry, parsed.origin);
        return link ? { language: 'Default', link } : null;
      }
      const link = absolutizeUrl(entry?.link || entry?.url || entry?.src || '', parsed.origin);
      return link ? { language: cleanText(entry?.language || entry?.label || '') || 'Default', link } : null;
    }).filter(Boolean);
  } catch {
    return [];
  }
}

/** Collect every usable iframe URL from a page, in document order. */
export function extractIframeUrls(html, pageUrl = '') {
  const out = [];
  const seen = new Set();
  for (const match of String(html ?? '').matchAll(/<iframe\b[^>]*>/gi)) {
    const tag = match[0];
    if (IFRAME_DENY_RE.test(tag)) continue;
    for (const attr of IFRAME_SRC_ATTRS) {
      const attrMatch = tag.match(new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
      const raw = attrMatch?.[1] ?? attrMatch?.[2] ?? attrMatch?.[3];
      const absolute = absolutizeUrl(raw, pageUrl);
      if (!absolute || IFRAME_DENY_RE.test(absolute) || /^about:blank$/i.test(absolute)) continue;
      if (!seen.has(absolute)) { seen.add(absolute); out.push(absolute); }
      break;
    }
  }
  return out;
}

/** Direct .mp4/.m3u8 URLs found in scripts, <video>/<source>, or attributes. */
export function extractMediaUrls(html, pageUrl = '') {
  const source = String(html ?? '').replace(/\\+u0026/gi, '&').replace(/\\+\//g, '/');
  const found = [];
  const seen = new Set();
  const push = raw => {
    const absolute = absolutizeUrl(raw, pageUrl);
    if (!absolute || seen.has(absolute) || PLACEHOLDER_MEDIA_RE.test(absolute)) return;
    seen.add(absolute);
    found.push(absolute);
  };
  for (const match of source.matchAll(/["'](?:file|src|url|source|play_?url|video_?url)["']\s*:\s*["']([^"']+)["']/gi)) {
    if (MEDIA_URL_RE.test(match[1]) || STREAM_HINT_RE.test(match[1])) push(match[1]);
  }
  for (const match of source.matchAll(/<(?:video|source|embed)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    if (MEDIA_URL_RE.test(match[1]) || STREAM_HINT_RE.test(match[1])) push(match[1]);
  }
  for (const match of source.matchAll(/https?:\/\/[^\s"'<>\\]+/gi)) {
    if (MEDIA_URL_RE.test(match[0])) push(match[0]);
  }
  const mp4 = found.filter(url => /\.mp4(?:$|[?#])/i.test(url));
  const m3u8 = found.filter(url => /\.m3u8(?:$|[?#])/i.test(url));
  return [...mp4, ...m3u8, ...found.filter(url => !mp4.includes(url) && !m3u8.includes(url))];
}

function packerToken(index, base) {
  let out = '', value = index;
  do {
    const rem = value % base;
    out = (rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36)) + out;
    value = Math.floor(value / base);
  } while (value > 0);
  return out;
}

function unescapeJsString(raw) {
  return String(raw).replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\s\S])/g, (match, escape) => {
    if (escape[0] === 'x' || escape[0] === 'u') {
      return String.fromCharCode(Number.parseInt(escape.slice(1), 16));
    }
    const simple = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' };
    return simple[escape] ?? escape;
  });
}

const PACKED_SCRIPT_RE = /eval\(\s*function\s*\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)[\s\S]{0,2000}?\}\s*\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])((?:\\.|(?!\5)[^\\])*)\5\s*\.\s*split\s*\(\s*['"]\|['"]\s*\)/g;

/** Pure string decoding of Dean Edwards-packed JW Player configs (no eval). */
export function unpackPackedScripts(html) {
  const source = String(html ?? '');
  if (!source.includes('eval(')) return '';
  const decoded = [];
  for (const match of source.matchAll(PACKED_SCRIPT_RE)) {
    const payload = unescapeJsString(match[2]);
    const base = Number(match[3]) || 62;
    const count = Number(match[4]);
    const words = unescapeJsString(match[6]).split('|');
    if (!payload || !count || count > 20_000 || payload.length > 400_000) continue;
    const dictionary = new Map();
    for (let i = 0; i < count; i += 1) dictionary.set(packerToken(i, base), words[i] ?? '');
    decoded.push(payload.replace(/\w+/g, token => (dictionary.has(token) ? dictionary.get(token) : token)));
  }
  return decoded.join('\n');
}

const PACKED_FILE_DENY_RE = /\.(?:js|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|map)(?:$|[?#])|google|doubleclick|googletagmanager|analytics|jwpcdn\.com\/(?:libraries|player)|schema\.org/i;

export function extractPackedConfigMedia(text, pageUrl = '') {
  const source = String(text ?? '').replace(/\\+\//g, '/').replace(/\\+u0026/gi, '&');
  const found = [];
  const seen = new Set();
  for (const match of source.matchAll(/["']?\b(?:file|src|source|play_?url|video_?url|hls|m3u8)["']?\s*[:=]\s*["']([^"']{6,2000})["']/gi)) {
    const absolute = absolutizeUrl(match[1], pageUrl);
    if (!/^https?:/i.test(absolute) || seen.has(absolute) || PACKED_FILE_DENY_RE.test(absolute)) continue;
    seen.add(absolute);
    found.push(absolute);
  }
  return found;
}

/** JS `location.href = ...` / meta-refresh redirects used by clone hosts. */
export function extractScriptRedirect(html, pageUrl = '') {
  const source = String(html ?? '').replace(/\\+\//g, '/');
  const patterns = [
    /(?:window\.|document\.)?location\.(?:href\s*=\s*|replace\(\s*|assign\(\s*)["']([^"']{4,2000})["']/i,
    /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*url\s*=\s*([^"'>]+)["']/i,
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (!match) continue;
    const absolute = absolutizeUrl(match[1], pageUrl);
    if (/^https?:/i.test(absolute) && absolute !== pageUrl) return absolute;
  }
  return null;
}

export function mediaUrlsFromJson(payload, pageUrl = '') {
  const found = [];
  const walk = (value, depth) => {
    if (depth > 6 || value == null) return;
    if (typeof value === 'string') {
      if (!/^https?:\/\/|^\/\//.test(value)) return;
      const absolute = absolutizeUrl(value, pageUrl);
      if (absolute && !found.includes(absolute) && !PLACEHOLDER_MEDIA_RE.test(absolute)) found.push(absolute);
      return;
    }
    if (Array.isArray(value)) { value.forEach(item => walk(item, depth + 1)); return; }
    if (typeof value === 'object') {
      for (const [key, nested] of Object.entries(value)) {
        if (PLAYER_API_KEYS.some(candidate => candidate.toLowerCase() === key.toLowerCase())
          || typeof nested === 'object') walk(nested, depth + 1);
      }
    }
  };
  walk(payload, 0);
  return found;
}

/** Replay a player's same-origin `POST /api/stream {filecode}` when required. */
export async function probePlayerApi(html, pageUrl, { timeoutMs = 6000, headers = {} } = {}) {
  const source = String(html ?? '').replace(/\\+\//g, '/');
  if (!/file_?code/i.test(source) || !/method\s*:\s*["']post["']/i.test(source)) return null;
  const fetchCall = source.match(/fetch\(\s*["']([^"']{2,200})["']/i)?.[1];
  const apiConstant = source.match(/[A-Za-z_$][\w$]*\s*=\s*["'](\/(?:[\w-]+\/)*(?:stream|video|source|play|embed)[\w-]*)["']/i)?.[1];
  const endpoint = absolutizeUrl(fetchCall || apiConstant || '', pageUrl);
  if (!/^https?:/i.test(endpoint)) return null;
  let sameOrigin = false;
  try { sameOrigin = new URL(endpoint).host === new URL(pageUrl).host; } catch { return null; }
  if (!sameOrigin) return null;
  const filecode = new URL(pageUrl).pathname.split('/').filter(Boolean).pop() || '';
  if (!filecode) return null;
  try {
    const res = await fetchWithWalls(endpoint, {
      headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
      timeoutMs, retries: 0, allowPrivate: /^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(pageUrl),
    });
    if (!res.ok) return null;
    const urls = mediaUrlsFromJson(res.json(), pageUrl);
    return urls[0] ? { url: urls[0], endpoint } : null;
  } catch {
    return null;
  }
}

/**
 * Ravok / VPlayer-style players POST `{hash, r}` to their same-origin
 * `/player/index.php?data=<id>&do=getVideo` endpoint and receive the real HLS
 * `videoSource`. Replay that exact browser request when no static source exists.
 */
export async function probeRavokApi(html, pageUrl, { referer = '', timeoutMs = 6000, headers = {} } = {}) {
  const source = String(html ?? '');
  const idMatch = source.match(/\bVPlayer\s*\(\s*["']([a-zA-Z0-9_-]{8,})["']/);
  if (!idMatch) return null;
  if (!/\/player\/index\.php\?data=/i.test(source)
    && !/\/player\/assets\/scripts\.php/i.test(source)
    && !/ravok\.buzz/i.test(pageUrl)) return null;
  let endpoint, id;
  try {
    id = idMatch[1];
    endpoint = absolutizeUrl(`/player/index.php?data=${encodeURIComponent(id)}&do=getVideo`, pageUrl);
    if (new URL(endpoint).host !== new URL(pageUrl).host) return null;
  } catch { return null; }
  const form = new URLSearchParams({ hash: id, r: referer || pageUrl }).toString();
  try {
    const res = await fetchWithWalls(endpoint, {
      method: 'POST',
      body: form,
      referer: pageUrl,
      headers: {
        ...headers,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'X-Requested-With': 'XMLHttpRequest',
      },
      timeoutMs, retries: 0, allowPrivate: /^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(pageUrl),
    });
    if (!res.ok) return null;
    let payload = res.json();
    if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch { return null; }
    }
    const urls = mediaUrlsFromJson(payload, pageUrl);
    const media = urls.find(url => looksLikeMedia(url) || STREAM_HINT_RE.test(url)) || urls[0];
    return media ? { url: media, endpoint } : null;
  } catch {
    return null;
  }
}

/**
 * Candidate player URLs for a raw link. Always includes the original URL,
 * followed by derived embed paths for known download hosts.
 */
export function playerUrlCandidates(url) {
  const candidates = [url];
  for (const rule of PLAYER_RULES) {
    if (!rule.match.test(url)) continue;
    try {
      for (const derived of rule.candidates(url)) {
        if (derived && !candidates.includes(derived)) candidates.push(derived);
      }
    } catch { /* ignore bad rule */ }
  }
  return candidates;
}

/** Walk a single candidate URL through nested wrappers until direct media. */
async function walkCandidate(startUrl, {
  referer, cookieJar, cookie = '', ua = '', timeoutMs, fetchTimeoutMs, allowPrivate,
}) {
  const startedAt = Date.now();
  const visited = new Set();
  const collected = [];
  const texts = [];
  let current = startUrl;
  let previousUrl = null;
  let firstIframe = null;
  let blockedBy = null;
  let ok = false;
  let httpStatus = 0;
  let hops = 0;

  for (let hop = 0; hop < MAX_EMBED_HOPS; hop += 1) {
    if (!current || visited.has(current) || Date.now() - startedAt > timeoutMs) break;
    visited.add(current);
    hops += 1;

    const hopReferer = hop === 0 ? referer : previousUrl;
    const res = await fetchWithWalls(current, {
      referer: hopReferer,
      cookie,
      ua,
      cookieJar,
      timeoutMs: Math.min(fetchTimeoutMs, Math.max(1500, timeoutMs - (Date.now() - startedAt))),
      retries: 0,
      maxRedirects: 3,
      allowPrivate,
    });
    httpStatus = res.status;
    if (res.blocked && !blockedBy) blockedBy = res.blocked;
    if (!res.ok) break;
    ok = true;

    const html = res.text();
    texts.push(html.slice(0, 8192));
    // The hop itself may already be a playable file (direct iframe / redirect).
    if (looksLikeMedia(current) && !collected.includes(current)) collected.push(current);
    const unpacked = unpackPackedScripts(html);
    for (const url of extractMediaUrls(unpacked ? `${html}\n${unpacked}` : html, current)) {
      if (!collected.includes(url)) collected.push(url);
    }
    if (unpacked) {
      for (const url of extractPackedConfigMedia(unpacked, current)) {
        if (!collected.includes(url)) collected.push(url);
      }
    }
    const iframeSrc = extractIframeUrls(html, current)[0] || decodePlayerPhpData(current)[0]?.link || null;
    if (!collected.length && !iframeSrc) {
      const api = await probePlayerApi(html, current, {
        timeoutMs: Math.max(1500, fetchTimeoutMs - 1000),
        headers: buildRequestHeaders({ url: current, referer: hopReferer, dest: 'document' }),
      });
      if (api?.url) collected.push(api.url);
      else {
        const ravok = await probeRavokApi(unpacked ? `${html}\n${unpacked}` : html, current, {
          referer: hopReferer || current,
          timeoutMs: Math.max(1500, fetchTimeoutMs - 1000),
          headers: buildRequestHeaders({ url: current, referer: hopReferer, dest: 'document' }),
        });
        if (ravok?.url) collected.push(ravok.url);
      }
    }
    const scriptRedirect = !collected.length ? extractScriptRedirect(html, current) : null;
    if (!iframeSrc && scriptRedirect) {
      previousUrl = current;
      current = scriptRedirect;
      continue;
    }
    if (!iframeSrc) break;
    if (!firstIframe) firstIframe = iframeSrc;
    if (!looksLikeMedia(iframeSrc)) {
      previousUrl = current;
      current = iframeSrc;
      continue;
    }
    if (!collected.includes(iframeSrc)) collected.push(iframeSrc);
    break;
  }

  return {
    ok, httpStatus, blockedBy, hops, collected, firstIframe,
    dead: texts.some(text => DEAD_PAGE_RE.test(text)),
    textSample: cleanText(texts.join(' ')).slice(0, 400),
  };
}

/**
 * Resolve any embed/download link to playable direct media (or the deepest
 * browser-embeddable player page). Tries derived player URLs when a download
 * link does not resolve, and optionally falls back to headless Chromium.
 */
export async function resolveEmbed(pageUrl, {
  referer = null,
  cookie = '',
  ua = '',
  timeoutMs = EMBED_TIMEOUT_MS,
  fetchTimeoutMs = Math.min(8000, TIMEOUT_MS),
  allowPrivate = false,
  browser = BROWSER_FALLBACK,
} = {}) {
  const startedAt = Date.now();
  const cookieJar = new CookieJar();
  if (cookie) cookieJar.absorb(String(cookie).split(/;\s*/), pageUrl);
  let browserInfo = null;
  const candidates = playerUrlCandidates(pageUrl);
  const tried = [];
  let best = null;
  let browserMedia = null;

  for (const candidate of candidates) {
    if (Date.now() - startedAt > timeoutMs) break;
    const remaining = Math.max(1500, timeoutMs - (Date.now() - startedAt));
    const walk = await walkCandidate(candidate, {
      referer, cookieJar, cookie, ua, timeoutMs: remaining,
      fetchTimeoutMs: Math.min(fetchTimeoutMs, remaining), allowPrivate,
    });
    tried.push({ url: candidate, status: walk.collected.length ? 'resolved' : walk.blockedBy ? 'blocked' : walk.ok ? 'no-media' : 'unreachable', httpStatus: walk.httpStatus });
    if (!best || walk.collected.length > best.collected.length || (!best.collected.length && walk.ok)) best = walk;
    if (walk.collected.length) break;
  }

  let mediaUrls = best?.collected ?? [];
  if (!mediaUrls.length && browser && Date.now() - startedAt < timeoutMs) {
    browserInfo = await solveWithBrowser(pageUrl, {
      referer: referer || pageUrl,
      timeoutMs: Math.max(2000, timeoutMs - (Date.now() - startedAt)),
    });
    browserMedia = browserInfo?.media || null;
    const browserHtmlMedia = browserInfo?.html
      ? extractMediaUrls(browserInfo.html, pageUrl).filter(looksLikeMedia)
      : [];
    if (browserInfo?.cookies) {
      cookieJar.absorb(browserInfo.cookies.split(/;\s*/), pageUrl);
      // A Cloudflare Managed Challenge issues cf_clearance to the browser.
      // Re-run the static walk with that clearance AND the exact browser UA
      // (Cloudflare binds clearance to IP + UA + TLS fingerprint).
      const retryCookie = browserInfo.cookies;
      const retryUa = browserInfo.userAgent || ua;
      for (const candidate of candidates) {
        if (Date.now() - startedAt > timeoutMs) break;
        const remaining = Math.max(1500, timeoutMs - (Date.now() - startedAt));
        const walk = await walkCandidate(candidate, {
          referer, cookieJar, cookie: retryCookie, ua: retryUa,
          timeoutMs: remaining,
          fetchTimeoutMs: Math.min(fetchTimeoutMs, remaining), allowPrivate,
        });
        if (walk.collected.length) { best = walk; break; }
        if (!best?.blockedBy && walk.blockedBy) best = walk;
      }
    }
    mediaUrls = best?.collected ?? [];
    if (!mediaUrls.length && browserMedia) mediaUrls.push(browserMedia);
    for (const url of browserHtmlMedia) {
      if (!mediaUrls.includes(url)) mediaUrls.push(url);
    }
  }

  const status = mediaUrls.length ? 'resolved'
    : best?.blockedBy ? 'blocked'
      : best?.dead ? 'dead'
        : best?.ok ? 'no-media'
          : 'unreachable';

  const mediaReferer = (best?.firstIframe && !looksLikeMedia(best.firstIframe))
    ? best.firstIframe : (pageUrl || referer);
  return {
    ok: best?.ok ?? false,
    status,
    blockedBy: best?.blockedBy ?? null,
    videoUrl: mediaUrls[0] ?? null,
    mediaUrls,
    referer: mediaReferer,
    cookie: cookieJar.header(mediaUrls[0] || pageUrl) || '',
    iframeSrc: best?.firstIframe ?? null,
    redirectTarget: mediaUrls[0] ?? best?.firstIframe ?? pageUrl,
    via: browserInfo && mediaUrls.length
      ? `browser:${browserInfo.engine}`
      : (candidates.length > 1 && mediaUrls.length ? 'rule' : 'static'),
    browser: browserInfo ? { engine: browserInfo.engine, userAgent: browserInfo.userAgent } : null,
    userAgent: browserInfo?.userAgent || '',
    candidatesTried: tried,
    hops: best?.hops ?? 0,
    httpStatus: best?.httpStatus ?? 0,
    error: best?.ok ? null : best?.textSample || null,
  };
}
