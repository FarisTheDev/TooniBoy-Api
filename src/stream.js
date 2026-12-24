/**
 * CORS-safe media / HLS proxy.
 * Rewrites HLS playlists so segments, keys and subtitles all route back through
 * this endpoint, forwards Range headers for seeking, sends hotlink-safe
 * Referer/Origin/Cookie headers, and never pipes challenge HTML into a player.
 */

import { STREAM_TIMEOUT_MS } from './config.js';
import { absolutizeUrl } from './html.js';
import { assertPublicUrl, buildRequestHeaders, fetchWithWalls } from './http.js';

const MEDIA_EXT_RE = /\.(?:m3u8|mp4|m4v|webm|mkv|mov|ts|m4s|aac|mp3|vtt|srt)(?:$|[?#])/i;
const MEDIA_HINT_RE = /\/(?:hls|hls2|stream|segments?|media|video|manifest|playlist)\/|\b(?:manifest|playlist|mimeType=video)\b|\.m3u8/i;

export function isMediaUrl(url = '') {
  return MEDIA_EXT_RE.test(url) || MEDIA_HINT_RE.test(url);
}

function proxyMediaUrl(url, base, referer, cookie) {
  let out = `${base}/stream?url=${encodeURIComponent(url)}`;
  if (referer) out += `&referer=${encodeURIComponent(referer)}`;
  if (cookie) out += `&cookie=${encodeURIComponent(cookie)}`;
  return out;
}

/** Rewrite every URI in an m3u8 playlist to go through the stream proxy. */
export function rewriteM3u8(playlist, mediaUrl, base, referer = '', cookie = '') {
  const lines = String(playlist).split(/\r?\n/);
  const rewriteUri = raw => {
    const absolute = absolutizeUrl(raw, mediaUrl);
    if (!absolute || !/^https?:/i.test(absolute)) return raw;
    return proxyMediaUrl(absolute, base, referer || absolute, cookie);
  };
  return lines.map(line => {
    if (line.startsWith('#')) {
      // #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, #EXT-X-I-FRAME-STREAM-INF, #EXT-X-SESSION-KEY
      if (!/URI\s*=/i.test(line)) return line;
      return line.replace(/URI\s*=\s*"([^"]+)"/gi, (match, uri) => `URI="${rewriteUri(uri)}"`);
    }
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('data:')) return line;
    return rewriteUri(trimmed);
  }).join('\n');
}

const RELAY_HEADERS = [
  'content-type', 'content-length', 'content-range', 'accept-ranges',
  'etag', 'last-modified',
];

/**
 * Fetch and serve a media resource.
 * Returns `{ ok, status, headers, body }`; `body` is a Buffer (binary) or
 * string (rewritten playlist). On an upstream anti-bot wall returns a
 * structured JSON error instead of challenge HTML.
 */
export async function proxyStream(rawUrl, {
  base = '',
  referer = '',
  cookie = '',
  range = '',
  inboundCookie = '',
  allowPrivate = false,
  timeoutMs = STREAM_TIMEOUT_MS,
  ua = '',
} = {}) {
  let target;
  try {
    target = await assertPublicUrl(rawUrl, { allowPrivate });
  } catch (err) {
    return { ok: false, status: 400, headers: {}, body: { success: false, error: err.message, status: 'invalid-url' } };
  }
  if (!isMediaUrl(target.toString())) {
    return { ok: false, status: 400, headers: {}, body: { success: false, error: 'Target does not look like a media resource', status: 'invalid-media' } };
  }

  const extra = {};
  if (range) extra.Range = range;
  const cookieValue = [cookie, inboundCookie].filter(Boolean).join('; ') || undefined;
  let res = await fetchWithWalls(target.toString(), {
    referer: referer || undefined,
    origin: referer ? new URL(referer).origin : undefined,
    cookie: cookieValue,
    dest: 'video',
    mode: range ? 'cors' : 'no-cors',
    headers: extra,
    timeoutMs,
    retries: 1,
    allowPrivate,
    ua,
  });

  // One hotlink retry with the target's own origin as Referer/Origin and any
  // cookies the first response just issued.
  if (res.blocked) {
    const retry = await fetchWithWalls(target.toString(), {
      referer: `${target.origin}/`,
      origin: target.origin,
      dest: 'video',
      extra,
      timeoutMs,
      retries: 0,
      allowPrivate,
      ua,
    });
    if (!retry.blocked && retry.ok) res = retry;
  }

  if (res.blocked || (!res.ok && res.status >= 400)) {
    return {
      ok: false,
      status: res.blocked ? 403 : (res.status || 502),
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: {
        success: false,
        status: 'blocked',
        blockedBy: res.blocked,
        upstreamStatus: res.status,
        error: res.blocked
          ? `Upstream anti-bot check refused the request (${res.blocked}, HTTP ${res.status}). Pass the real player page as referer or a clearance cookie.`
          : `Upstream returned HTTP ${res.status}`,
      },
    };
  }

  const headers = { 'Access-Control-Allow-Origin': '*' };
  for (const name of RELAY_HEADERS) {
    const value = res.headers?.get(name);
    if (value) headers[name] = value;
  }
  headers['Access-Control-Expose-Headers'] = 'Content-Length, Content-Range, Accept-Ranges';
  headers['Cache-Control'] = /\.m3u8(?:$|[?#])/i.test(target.toString()) ? 'public, max-age=60' : 'public, max-age=3600';

  const contentType = res.headers?.get('content-type') || '';
  const isPlaylist = /\.m3u8(?:$|[?#])/i.test(target.toString())
    || /mpegurl/i.test(contentType)
    || res.buffer().subarray(0, 16).toString('utf8').trim().startsWith('#EXTM3U');
  if (isPlaylist) {
    headers['Content-Type'] = 'application/vnd.apple.mpegurl; charset=utf-8';
    delete headers['Content-Length'];
    return {
      ok: true, status: res.status, headers,
      body: rewriteM3u8(res.text(), target.toString(), base, referer || `${target.origin}/`, cookie),
    };
  }
  return { ok: true, status: res.status, headers, body: res.buffer() };
}

/**
 * Tiny Range pre-flight probe used before advertising a resolved URL as
 * working. A HEAD request is not used because many CDNs reject HEAD; a 0-1KB
 * range fetch verifies both availability and that the body is real media (not
 * an HTML anti-bot challenge or a 404 page).
 */
export async function probeMediaUrl(rawUrl, {
  referer = '',
  cookie = '',
  timeoutMs = 6000,
  allowPrivate = false,
  ua = '',
} = {}) {
  let target;
  try {
    target = await assertPublicUrl(rawUrl, { allowPrivate });
  } catch (err) {
    return { ok: false, status: 400, blockedBy: null, reason: err.message };
  }

  const attempt = (ref, cook) => fetchWithWalls(target.toString(), {
    referer: ref || undefined,
    origin: ref ? new URL(ref).origin : undefined,
    cookie: cook || undefined,
    dest: 'video',
    mode: 'cors',
    headers: { Range: 'bytes=0-1023' },
    timeoutMs,
    retries: 0,
    allowPrivate,
    ua,
  });

  let res = await attempt(referer || `${target.origin}/`, cookie);
  if (res.blocked || (!res.ok && res.status >= 400)) {
    const retry = await attempt(`${target.origin}/`, '');
    if (!retry.blocked && retry.ok) res = retry;
  }
  if (res.blocked) return { ok: false, status: 403, blockedBy: res.blocked, reason: 'anti-bot wall' };
  if (!res.ok || ![200, 206, 304].includes(res.status)) {
    return { ok: false, status: res.status || 502, blockedBy: null, reason: `HTTP ${res.status || 0}` };
  }

  const contentType = String(res.headers?.get('content-type') || '').toLowerCase();
  const head = res.buffer().subarray(0, 128).toString('utf8').trim();
  if (contentType.includes('text/html') || /^<(?:!doctype|html)/i.test(head)
      || /cf-chl-|just a moment|challenge-platform/i.test(head)) {
    return { ok: false, status: 403, blockedBy: 'challenge', reason: 'HTML challenge page' };
  }
  if (/\.m3u8(?:$|[?#])/i.test(target.toString()) && !head.startsWith('#EXTM3U')) {
    return { ok: false, status: 502, blockedBy: null, reason: 'invalid HLS playlist' };
  }
  return { ok: true, status: res.status, blockedBy: null, contentType, url: target.toString() };
}

export { buildRequestHeaders };
