/**
 * Hardened HTTP client: browser-faithful headers, Referer chains, per-host
 * cookie jars, redirect validation, challenge classification, retries with
 * jittered backoff, optional outbound proxy and optional FlareSolverr.
 *
 * This handles ordinary anti-bot walls (UA/TLS fingerprint heuristics,
 * hotlink checks, session/clearance cookies, soft JS interstitials). It does
 * not defeat CAPTCHAs, paywalls, or DRM — those require legitimate access.
 */

import { execFile } from 'node:child_process';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import {
  BASE_URL, FLARESOLVERR_TIMEOUT_MS, FLARESOLVERR_URL, HTTP_PROXY,
  MAX_RETRIES, TIMEOUT_MS, USER_AGENTS,
} from './config.js';

export const BROWSER_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,hi;q=0.7',
  'Accept-Encoding': 'gzip, deflate, br',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Cache-Control': 'max-age=0',
};

const CF_CHALLENGE_RE = /cf-chl-|_cf_chl_opt|challenge-platform|cf-turnstile|cf_clearance|just a moment\.\.\.|checking your browser|enable javascript and cookies to continue|attention required!|why have i been blocked|sorry, you have been blocked/i;
const CHALLENGE_RE = /verify you are (?:a )?(?:human|robot)|are you a robot|captcha|security check|unusual traffic|not a robot|please complete the security check/i;
const CF_STATUS = new Set([403, 429, 503, 520, 521, 522, 523, 524]);

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);

let undiciFetch = null;
let proxyAgent = null;
let proxyInit = null;
function ensureProxy() {
  if (!HTTP_PROXY || process.env.VERCEL || proxyInit) return proxyInit;
  // Computed specifier: optional local-only proxy helper, never bundled/traced by Vercel.
  const spec = 'undici';
  proxyInit = import(spec).then(({ fetch: fetchFn, ProxyAgent }) => {
    undiciFetch = fetchFn;
    proxyAgent = new ProxyAgent(HTTP_PROXY);
  }).catch(() => {
    console.warn('[http] HTTP_PROXY set but "undici" is not installed; ignoring proxy. Run: npm i undici');
  });
  return proxyInit;
}

export function pickUserAgent(seed = 0) {
  return USER_AGENTS[Math.abs(seed) % USER_AGENTS.length] || USER_AGENTS[0];
}

export function classifyUpstreamBlock(status, contentType = '', bodyText = '', headers = null) {
  const get = name => (typeof headers?.get === 'function' ? headers.get(name) : '') || '';
  const server = get('server').toLowerCase();
  const mitigated = get('cf-mitigated').toLowerCase() === 'challenge';
  const html = /html/i.test(contentType);
  const sample = String(bodyText).slice(0, 8192);

  if (mitigated) return 'cloudflare';
  if (CF_STATUS.has(status) && server.includes('cloudflare')) return 'cloudflare';
  if (html && CF_CHALLENGE_RE.test(sample)) return 'cloudflare';
  if ((status === 403 || status === 503) && html && CHALLENGE_RE.test(sample)) return 'challenge';
  if (status === 403 && html) return 'bot-wall';
  if (status === 429) return 'rate-limit';
  if (status >= 200 && status < 300 && html && CHALLENGE_RE.test(sample)) return 'challenge';
  return null;
}

export function fetchSite(url, referer) {
  try {
    const target = new URL(url);
    const from = new URL(referer);
    if (target.origin === from.origin) return 'same-origin';
    if (target.hostname === from.hostname
      || target.hostname.endsWith(`.${from.hostname}`)
      || from.hostname.endsWith(`.${target.hostname}`)) return 'same-site';
    return 'cross-site';
  } catch {
    return 'cross-site';
  }
}

/** Build browser-faithful request headers, including accurate Sec-Fetch-* context. */
/** Keep header values ByteString-safe (Node fetch rejects non-ASCII headers). */
const asciiHeader = value => (value == null ? value
  : String(value).replace(/[^\x20-\x7E]/g, ch => encodeURIComponent(ch)));

export function buildRequestHeaders({
  url, referer, origin, cookie, dest = 'document', mode, ua, extra = {},
} = {}) {
  const headers = {
    ...BROWSER_HEADERS,
    'User-Agent': ua || pickUserAgent(),
    'Sec-Fetch-Dest': dest,
    'Sec-Fetch-Mode': mode || (dest === 'document' ? 'navigate' : 'cors'),
  };
  if (referer) {
    headers.Referer = asciiHeader(referer);
    headers['Sec-Fetch-Site'] = fetchSite(url, referer);
  } else {
    headers['Sec-Fetch-Site'] = 'none';
  }
  if (origin) headers.Origin = asciiHeader(origin);
  if (cookie) headers.Cookie = asciiHeader(cookie);
  return { ...headers, ...Object.fromEntries(
    Object.entries(extra).map(([key, value]) => [key, asciiHeader(value)]),
  ) };
}

/** Per-host cookie jar that survives redirect and embed hops. */
export class CookieJar {
  constructor() {
    this.hosts = new Map();
  }

  absorb(setCookies = [], url = '') {
    let host = '';
    try { host = new URL(url).host; } catch { return; }
    const jar = this.hosts.get(host) || new Map();
    for (const raw of setCookies) {
      const [pair] = String(raw).split(';');
      const idx = pair.indexOf('=');
      if (idx <= 0) continue;
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (name) jar.set(name, value);
    }
    if (jar.size) this.hosts.set(host, jar);
  }

  header(url = '') {
    let host = '';
    try { host = new URL(url).host; } catch { return ''; }
    const jar = this.hosts.get(host);
    if (!jar?.size) return '';
    return [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  }
}

const PRIVATE_IPV4_RE = /^(?:0\.|10\.|127\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.0\.0\.|192\.0\.2\.|192\.168\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|224\.|2[3-5]\d\.)/;

export function isPrivateIp(address) {
  const ip = String(address || '').replace(/^\[|\]$/g, '');
  const family = isIP(ip);
  if (family === 4) return PRIVATE_IPV4_RE.test(ip);
  if (family === 6) {
    const lower = ip.toLowerCase();
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd')
      || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')
      || lower.startsWith('::ffff:');
  }
  return false;
}

/** SSRF guard: only public http(s) destinations, no embedded credentials. */
export async function assertPublicUrl(raw, { allowPrivate = false } = {}) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('Invalid URL'); }
  if (!/^https?:$/i.test(url.protocol)) throw new Error('Only http(s) URLs are allowed');
  if (url.username || url.password) throw new Error('URLs with embedded credentials are not allowed');
  if (allowPrivate) return url;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === 'metadata.google.internal') {
    throw new Error('Private network target rejected');
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Private network target rejected');
    return url;
  }
  let records = [];
  try { records = await dnsLookup(host, { all: true }); } catch { throw new Error('DNS lookup failed'); }
  if (!records.length || records.some(record => isPrivateIp(record.address))) {
    throw new Error('Private network target rejected');
  }
  return url;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function readSetCookies(headers) {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const single = headers.get('set-cookie');
  return single ? [single] : [];
}

/** Resolve a FlareSolverr challenge if configured; returns {cookie, userAgent, html}. */
async function solveWithFlareSolverr(targetUrl) {
  if (!FLARESOLVERR_URL) return null;
  try {
    const res = await fetch(`${FLARESOLVERR_URL}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd: 'request.get', url: targetUrl, maxTimeout: FLARESOLVERR_TIMEOUT_MS }),
      signal: AbortSignal.timeout(FLARESOLVERR_TIMEOUT_MS + 3000),
    });
    if (!res.ok) return null;
    const body = await res.json();
    if (body?.status !== 'ok' || !body.solution) return null;
    return {
      html: body.solution.response || '',
      cookie: body.solution.cookies?.map(c => `${c.name}=${c.value}`).join('; ') || '',
      userAgent: body.solution.userAgent || '',
      finalUrl: body.solution.url || targetUrl,
    };
  } catch {
    return null;
  }
}

const CURL_FALLBACK = process.env.CURL_FALLBACK !== '0';

/**
 * Some CDNs distinguish Node/OpenSSL's ClientHello from curl/Chromium and
 * issue a TLS-fingerprint challenge even from a clean IP. When the native
 * fetch hits such a wall, replay the exact same browser request through the
 * system `curl` binary (zero npm dependencies; gracefully skipped if absent).
 * SSRF validation has already run before this is called.
 */
function curlReplay(url, headers, timeoutMs = TIMEOUT_MS, { method = 'GET', body = undefined } = {}) {
  if (!CURL_FALLBACK) return Promise.resolve(null);
  const args = [
    '-sS', '-i', '--compressed', '--max-redirs', '0',
    '--max-time', String(Math.max(2, Math.ceil(timeoutMs / 1000))),
  ];
  if (method === 'POST' && body != null) args.push('-X', 'POST', '--data', String(body));
  for (const [key, value] of Object.entries(headers || {})) {
    if (/^(?:accept-encoding|host|connection|content-length|transfer-encoding)$/i.test(key)) continue;
    args.push('-H', `${key}: ${value}`);
  }
  args.push(url);
  return new Promise(resolve => {
    execFile('curl', args, { encoding: 'buffer', maxBuffer: 12 * 1024 * 1024, timeout: timeoutMs + 2000 },
      (err, stdout) => {
        if (err || !stdout) { resolve(null); return; }
        const raw = Buffer.from(stdout);
        const crlf = raw.indexOf('\r\n\r\n');
        const lf = raw.indexOf('\n\n');
        const sep = crlf >= 0 ? crlf : lf;
        if (sep < 0) { resolve(null); return; }
        const head = raw.subarray(0, sep).toString('utf8');
        const body = raw.subarray(sep + (crlf >= 0 ? 4 : 2));
        const lines = head.split(/\r?\n/);
        const status = Number(lines[0]?.match(/^HTTP\/\S+\s+(\d{3})/)?.[1] || 0);
        if (!status) { resolve(null); return; }
        const responseHeaders = new Headers();
        const setCookies = [];
        for (const line of lines.slice(1)) {
          const idx = line.indexOf(':');
          if (idx <= 0) continue;
          const key = line.slice(0, idx).trim();
          const value = line.slice(idx + 1).trim();
          try { responseHeaders.append(key, value); } catch { /* skip bad header */ }
          if (key.toLowerCase() === 'set-cookie') setCookies.push(value);
        }
        const contentType = responseHeaders.get('content-type') || '';
        const blocked = classifyUpstreamBlock(status, contentType, body.subarray(0, 8192).toString('utf8'), responseHeaders);
        resolve({
          ok: status >= 200 && status < 300,
          status,
          blocked,
          setCookies,
          headers: responseHeaders,
          finalUrl: url,
          contentType,
          buffer: () => body,
          text: () => body.toString('utf8'),
          json: () => { try { return JSON.parse(body.toString('utf8')); } catch { return null; } },
          error: null,
          via: 'curl',
        });
      });
  });
}

/**
 * Fetch a URL through every wall we legitimately can:
 *   - browser-faithful headers + Referer chain + Sec-Fetch-* context
 *   - cookie persistence across redirects and retries
 *   - manual redirect following (safe against hostile Location headers)
 *   - exponential backoff with jitter on transient failures
 *   - optional FlareSolverr for JS challenge walls
 *
 * Never throws; returns a normalized result with `status`, `blocked`, `text()`,
 * `json()`, `setCookies`, `finalUrl` and `error`.
 */
export async function fetchWithWalls(url, {
  headers = {},
  referer = null,
  origin = null,
  dest = 'document',
  cookie = '',
  cookieJar = null,
  timeoutMs = TIMEOUT_MS,
  retries = MAX_RETRIES,
  maxRedirects = 5,
  allowPrivate = false,
  flaresolverr = Boolean(FLARESOLVERR_URL),
  uaSeed = 0,
  ua = '',
  method = 'GET',
  body = undefined,
} = {}) {
  let current = url;
  let activeHeaders = headers;
  let activeReferer = referer;
  let activeOrigin = origin;
  let activeCookie = cookie;
  let lastError = null;

  for (let redirect = 0; redirect <= maxRedirects; redirect += 1) {
    let target;
    try {
      target = await assertPublicUrl(current, { allowPrivate });
    } catch (err) {
      return { ok: false, status: 0, blocked: null, setCookies: [], headers: null, finalUrl: current, buffer: () => Buffer.alloc(0), text: () => '', json: () => null, error: err.message };
    }

    let result = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const jarCookie = cookieJar?.header(target.toString()) || '';
      const combinedCookie = [activeCookie, jarCookie].filter(Boolean).join('; ') || undefined;
      const requestHeaders = buildRequestHeaders({
        url: target.toString(),
        referer: activeReferer,
        origin: activeOrigin,
        cookie: combinedCookie,
        dest,
        ua: ua || pickUserAgent(uaSeed + attempt),
        extra: activeHeaders,
      });

      try {
        await ensureProxy();
        const options = {
          method,
          ...(body != null ? { body } : {}),
          headers: requestHeaders,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        };
        if (proxyAgent && undiciFetch) options.dispatcher = proxyAgent;
        const fetchFn = undiciFetch || fetch;
        const response = await fetchFn(target.toString(), options);
        const setCookies = readSetCookies(response.headers);
        cookieJar?.absorb(setCookies, target.toString());

        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get('location');
          if (location && redirect < maxRedirects) {
            try {
              current = new URL(location, target).toString();
              activeReferer = target.toString();
              activeOrigin = null;
              // Keep cookies across redirects, drop stale explicit ones.
              activeCookie = '';
              break;
            } catch {
              return { ok: false, status: response.status, blocked: null, setCookies, headers: response.headers, finalUrl: current, buffer: () => Buffer.alloc(0), text: () => '', json: () => null, error: 'Bad redirect Location' };
            }
          }
          const redirectBody = Buffer.from(await response.arrayBuffer());
          return {
            ok: false, status: response.status, blocked: null, setCookies,
            headers: response.headers, finalUrl: target.toString(),
            buffer: () => redirectBody, text: () => redirectBody.toString('utf8'),
            json: () => null, error: 'Redirect loop or missing Location',
          };
        }

        const buffer = Buffer.from(await response.arrayBuffer());
        const contentType = response.headers.get('content-type') || '';
        const blocked = classifyUpstreamBlock(response.status, contentType, buffer.subarray(0, 8192).toString('utf8'), response.headers);

        result = {
          ok: response.ok,
          status: response.status,
          blocked,
          setCookies,
          headers: response.headers,
          finalUrl: target.toString(),
          contentType,
          buffer: () => buffer,
          text: () => buffer.toString('utf8'),
          json: () => { try { return JSON.parse(buffer.toString('utf8')); } catch { return null; } },
          error: null,
        };

        // A TLS-fingerprint challenge from Node fetch can pass via curl.
        if (blocked && attempt === retries) {
          const replayed = await curlReplay(target.toString(), requestHeaders, timeoutMs, { method, body });
          if (replayed && !replayed.blocked) {
            cookieJar?.absorb(replayed.setCookies, replayed.finalUrl);
            return replayed;
          }
        }

        // Try FlareSolverr once on a Cloudflare/challenge wall.
        if (blocked && flaresolverr && attempt === retries) {
          const solved = await solveWithFlareSolverr(target.toString());
          if (solved) {
            if (solved.cookie) {
              cookieJar?.absorb([solved.cookie], target.toString());
              activeCookie = solved.cookie;
            }
            if (solved.userAgent) activeHeaders = { ...activeHeaders, 'User-Agent': solved.userAgent };
            if (solved.html && !classifyUpstreamBlock(200, 'text/html', solved.html)) {
              return {
                ok: true, status: 200, blocked: null, setCookies, headers: response.headers,
                finalUrl: solved.finalUrl, contentType: 'text/html',
                buffer: () => Buffer.from(solved.html), text: () => solved.html, json: () => null, error: null, via: 'flaresolverr',
              };
            }
          }
        }

        if (!blocked && (!RETRYABLE_STATUS.has(response.status) || attempt === retries)) return result;
        lastError = `HTTP ${response.status}${blocked ? ` (${blocked})` : ''}`;
      } catch (err) {
        lastError = err?.name === 'TimeoutError' ? 'timeout' : (err?.message || 'network error');
      }

      if (attempt < retries) {
        const backoff = Math.min(2000, 250 * (2 ** attempt)) + Math.floor(Math.random() * 250);
        await sleep(backoff);
      }
    }
    if (result && !RETRYABLE_STATUS.has(result.status)) return result;
  }

  return {
    ok: false, status: 0, blocked: null, setCookies: [], headers: null,
    finalUrl: current, contentType: '', buffer: () => Buffer.alloc(0), text: () => '', json: () => null,
    error: lastError || 'request failed',
  };
}

/** Convenience: fetch an absolute site path/on-site URL with site-aware Referer. */
export function fetchSitePage(pathOrUrl, { cookieJar, referer, timeoutMs = TIMEOUT_MS, baseUrl = BASE_URL } = {}) {
  const url = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${baseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
  let allowPrivate = false;
  try {
    const host = new URL(baseUrl).hostname;
    allowPrivate = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch { /* baseUrl invalid */ }
  return fetchWithWalls(url, {
    cookieJar,
    referer: referer || `${baseUrl}/`,
    timeoutMs,
    allowPrivate,
  });
}
