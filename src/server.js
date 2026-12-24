/**
 * Zero-dependency HTTP API server for the tooniboy scraper.
 * Binds to HOST:PORT (0.0.0.0:3000 by default) for local use or live preview.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BASE_URL, HOST, PORT, PUBLIC_URL, SITES, resolveSite } from './config.js';
import { TooniboyScraper } from './scraper.js';
import { proxyStream } from './stream.js';
import { embedProxyHtml, errorPlayerHtml, playerHtml, videoPlayerHtml } from './player.js';
import { fetchWithWalls } from './http.js';
import { looksLikeMedia } from './embed.js';

const scraper = new TooniboyScraper();
const scrapers = new Map([[scraper.baseUrl, scraper]]);

/** Select the upstream site per request (`?site=animesalt`, `x-site`, or site URL). */
function scraperFor(url, req = {}) {
  const selector = param(url, 'site') || req.headers['x-site'] || '';
  if (!selector) return scraper;
  const site = resolveSite(selector);
  if (site.baseUrl === scraper.baseUrl) return scraper;
  let instance = scrapers.get(site.baseUrl);
  if (!instance) {
    instance = new TooniboyScraper({ site: site.baseUrl, baseUrl: site.baseUrl });
    scrapers.set(site.baseUrl, instance);
  }
  return instance;
}

const json = (res, data, status = 200, extraHeaders = {}) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': status === 200 ? 'public, max-age=60' : 'no-store',
    ...extraHeaders,
  });
  res.end(body);
};

const html = (res, body, status = 200) => {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Content-Security-Policy': 'frame-ancestors *',
    'Cache-Control': 'no-store',
  });
  res.end(body);
};

const ok = (res, data, stats, extraHeaders = {}) => json(res, {
  success: true,
  data,
  ...(stats ? { stats } : {}),
}, 200, extraHeaders);

const fail = (res, status, error, extra = {}) => json(res, { success: false, error, ...extra }, status);

function requestBase(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const proto = String(req.headers['x-forwarded-proto'] || (process.env.VERCEL ? 'https' : 'http'))
    .split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host
    || process.env.VERCEL_URL || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

function param(url, name, fallback = '') {
  return url.searchParams.get(name) ?? fallback;
}

/** Normalize the URL shapes Vercel can hand to a Node function. */
function normalizedUrl(req) {
  const headers = req.headers || {};
  const base = `http://${headers['x-forwarded-host'] || headers.host || 'localhost'}`;
  let url;
  try { url = new URL(req.url || '/', base); }
  catch { url = new URL('/', base); }

  const matched = url.searchParams.get('__path') || headers['x-matched-path'];
  if (typeof matched === 'string' && matched.startsWith('/')
      && !/^\/api\//.test(matched) && !/\.(?:js|cjs|mjs)$/.test(matched)) {
    try { url.pathname = new URL(matched, base).pathname; } catch { /* keep */ }
  }
  // Direct /api/<route> invocation (without or with a rewrite) must still work.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    url.pathname = url.pathname.slice(4) || '/';
  }
  // A function entry path (e.g. /api/index.cjs) is the root/health request.
  if (/^\/index\.(?:js|mjs|cjs)$/.test(url.pathname)) url.pathname = '/';
  return url;
}

/** Request handler usable both by the standalone HTTP server and Vercel Functions. */
export async function handleRequest(req, res) {
  req.headers ||= {};
  const url = normalizedUrl(req);
  // Keep the path percent-encoded: episode/series slugs can contain Unicode,
  // and passing a decoded slug into upstream URLs/Referer headers breaks fetch.
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const apiBase = requestBase(req);
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*',
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return;
  }
  if (method !== 'GET' && method !== 'HEAD') {
    fail(res, 405, 'Method not allowed. Use GET.');
    return;
  }

  if (path === '/' && !PUBLIC_URL) {
    // On deployments that bundle the static console (e.g. Vercel / gh-pages),
    // serve it at /; /health always returns JSON.
    try {
      const consoleHtml = await readFile(join(process.cwd(), 'index.html'), 'utf8');
      html(res, consoleHtml);
      return;
    } catch { /* no console file: fall through to health JSON */ }
  }

  if (path === '/' || path === '/health') {
    ok(res, {
      name: 'TooniBoy-Api',
      baseUrl: scraper.baseUrl,
      sites: Object.values(SITES).map(site => ({
        id: site.id,
        name: site.name,
        baseUrl: site.id === 'tooniboy' ? BASE_URL : site.baseUrl,
        selector: `?site=${site.id}`,
      })),
      status: 'ok',
      endpoints: [
        '/home', '/search?q=', '/series/:slug', '/series/:slug/season/:n',
        '/episode/:slug', '/catalog', '/category/:path', '/letter/:letter',
        '/movies', '/embed?url=', '/stream?url=', '/player?url=', '/player/embed?url=',
        '/proxy?url=',
      ],
    });
    return;
  }

  try {
    const sc = scraperFor(url, req);
    // ---- content endpoints -------------------------------------------------
    if (path === '/home') {
      ok(res, await sc.getHome());
      return;
    }
    if (path === '/search') {
      const q = param(url, 'q');
      if (!q) { fail(res, 400, 'Parameter "q" is required.'); return; }
      ok(res, await sc.search(q, Number(param(url, 'page', '1')) || 1));
      return;
    }
    let m = path.match(/^\/series\/([^/]+)\/season\/(\d+)$/);
    if (m) {
      ok(res, { slug: m[1], season: Number(m[2]), episodes: await sc.getSeasonEpisodes(m[1], m[2]) });
      return;
    }
    m = path.match(/^\/series\/([^/]+)$/);
    if (m) {
      ok(res, await sc.getSeries(m[1]));
      return;
    }
    m = path.match(/^\/episode\/([^/]+)$/);
    if (m) {
      const resolve = param(url, 'resolve', '1') !== '0';
      const data = await sc.getEpisode(m[1], {
        resolve, apiBase, cookie: param(url, 'cookie') || undefined,
      });
      ok(res, data, data.stats, { 'Cache-Control': 'no-store' });
      return;
    }
    if (path === '/catalog') {
      ok(res, await sc.getCatalog(Number(param(url, 'page', '1')) || 1));
      return;
    }
    if (path.startsWith('/category/')) {
      ok(res, await sc.getCategory(path.slice('/category/'.length), Number(param(url, 'page', '1')) || 1));
      return;
    }
    m = path.match(/^\/letter\/([^/]+)$/);
    if (m) {
      ok(res, await sc.getLetter(m[1], Number(param(url, 'page', '1')) || 1));
      return;
    }
    if (path === '/movies') {
      ok(res, await sc.getMovies(Number(param(url, 'page', '1')) || 1));
      return;
    }

    // ---- playback endpoints ------------------------------------------------
    if (path === '/embed') {
      const target = param(url, 'url');
      if (!target) { fail(res, 400, 'Parameter "url" is required.'); return; }
      const result = await sc.resolveLink(target, {
        referer: param(url, 'referer') || undefined,
        cookie: param(url, 'cookie') || undefined,
        ua: param(url, 'ua') || undefined,
      });
      if (param(url, 'json') === '1') {
        const streamReferer = result.referer || result.iframeSrc || target;
        ok(res, {
          ...result,
          streamUrl: result.videoUrl
            ? `${apiBase}/stream?url=${encodeURIComponent(result.videoUrl)}`
              + `&referer=${encodeURIComponent(streamReferer)}`
              + (result.cookie ? `&cookie=${encodeURIComponent(result.cookie)}` : '')
              + (result.userAgent ? `&ua=${encodeURIComponent(result.userAgent)}` : '')
            : null,
          playUrl: `${apiBase}/player?url=${encodeURIComponent(target)}`,
          embedUrl: `${apiBase}/player/embed?url=${encodeURIComponent(target)}`,
        }, undefined, { 'Cache-Control': 'no-store' });
      } else {
        res.writeHead(302, { Location: result.redirectTarget, 'Access-Control-Allow-Origin': '*' });
        res.end();
      }
      return;
    }

    if (path === '/stream') {
      const target = param(url, 'url');
      if (!target) { fail(res, 400, 'Parameter "url" is required.'); return; }
      const result = await proxyStream(target, {
        base: apiBase,
        referer: param(url, 'referer'),
        cookie: param(url, 'cookie'),
        range: req.headers.range || '',
        inboundCookie: req.headers.cookie || '',
        ua: param(url, 'ua') || req.headers['user-agent'] || '',
        allowPrivate: sc.allowPrivate(target),
      });
      if (!result.ok) { fail(res, result.status, result.body.error || 'Stream unavailable', result.body); return; }
      const headers = { ...result.headers, 'Content-Length': Buffer.byteLength(result.body) };
      res.writeHead(result.status, headers);
      if (method === 'HEAD') res.end();
      else res.end(result.body);
      return;
    }

    if (path === '/player/embed') {
      const target = param(url, 'url');
      if (!target) { html(res, errorPlayerHtml('Missing url parameter'), 400); return; }
      if (!/^https?:\/\//i.test(target)) { html(res, errorPlayerHtml('Invalid url parameter'), 400); return; }
      if (looksLikeMedia(target)) {
        html(res, videoPlayerHtml({
          videoUrl: target, apiBase, referer: param(url, 'referer'), title: param(url, 'title'),
        }));
        return;
      }
      const response = await fetchWithWalls(target, {
        referer: param(url, 'referer') || `${sc.baseUrl}/`,
        allowPrivate: sc.allowPrivate(target),
      });
      if (!response.ok) { html(res, errorPlayerHtml(`Upstream HTTP ${response.status} (${response.blocked || 'unreachable'})`), 502); return; }
      html(res, embedProxyHtml(response.text(), response.finalUrl || target, { apiBase }));
      return;
    }

    if (path === '/player') {
      const slug = param(url, 'slug');
      const target = param(url, 'url');
      let servers = [];
      let title = param(url, 'title') || 'Tooniboy Player';
      let poster = param(url, 'poster');
      if (slug) {
        const episode = await sc.getEpisode(slug, {
          resolve: true, apiBase, cookie: param(url, 'cookie') || undefined,
        });
        servers = episode.servers || [];
        title = param(url, 'title') || episode.title || title;
        poster = poster || episode.image || '';
      } else if (param(url, 'servers')) {
        try { servers = JSON.parse(param(url, 'servers')); } catch { /* ignore */ }
      }
      html(res, playerHtml({ servers, url: target, title, poster, apiBase }));
      return;
    }

    if (path === '/proxy') {
      const target = param(url, 'url');
      if (!target) { fail(res, 400, 'Parameter "url" is required.'); return; }
      const response = await fetchWithWalls(target, {
        referer: param(url, 'referer') || `${sc.baseUrl}/`,
        allowPrivate: sc.allowPrivate(target),
      });
      if (!response.ok) { fail(res, 502, `Upstream HTTP ${response.status} (${response.blocked || 'unreachable'})`); return; }
      html(res, embedProxyHtml(response.text(), response.finalUrl || target, { apiBase }));
      return;
    }

    fail(res, 404, `Unknown route: ${path}`);
  } catch (err) {
    fail(res, err.blocked ? 502 : 500, err.message, {
      blocked: err.blocked || null,
      status: err.status || undefined,
    });
  }
}

export function startServer({ host = HOST, port = PORT } = {}) {
  const server = createServer((req, res) => {
    handleRequest(req, res).catch(err => {
      console.error('[server] unhandled:', err);
      if (!res.headersSent) fail(res, 500, 'Internal error');
      else res.end();
    });
  });
  return new Promise(resolve => {
    server.listen(port, host, () => {
      console.log(`TooniBoy-Api listening on http://${host}:${server.address().port} (upstream: ${scraper.baseUrl})`);
      resolve(server);
    });
  });
}

if (process.argv[1] && import.meta.url && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}
