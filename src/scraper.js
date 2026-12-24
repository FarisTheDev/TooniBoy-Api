/**
 * High-level tooniboy.xyz scraper client.
 * Fetches pages through the hardened HTTP layer, parses them with theme-aware
 * parsers, and resolves every player to a playable stream or framable embed.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  BASE_URL, CACHE_TTL_MS, DOWNLOAD_HOST_RE, EMBED_TIMEOUT_MS,
  KNOWN_DEPRIORITIZED_HOSTS, RESOLVE_CONCURRENCY, resolveSite,
} from './config.js';
import { CookieJar, fetchSitePage } from './http.js';
import { looksLikeMedia, resolveEmbed } from './embed.js';
import { probeMediaUrl } from './stream.js';
import { TtlCache } from './cache.js';
import {
  parseEpisode, parseEpisodes, parseHome, parseListing, parseSearch, parseSeries,
} from './parsers.js';

const here = (() => {
  try { return dirname(fileURLToPath(import.meta.url)); }
  catch { return process.cwd(); }
})();
const DEAD_HOSTS_FILE = join(here, '..', 'data', 'dead-hosts.json');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Percent-encode a slug once, whether the caller passed it raw or encoded. */
function encodeSlug(slug) {
  const value = String(slug || '');
  try { return encodeURIComponent(decodeURIComponent(value)); }
  catch { return encodeURIComponent(value); }
}

/** Run tasks with a concurrency cap, preserving input order. */
async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try { results[index] = await fn(items[index], index); }
      catch (err) { results[index] = { error: err?.message || 'failed' }; }
    }
  });
  await Promise.all(workers);
  return results;
}

export class TooniboyScraper {
  constructor({ baseUrl = BASE_URL, site = '', cacheTtlMs = CACHE_TTL_MS, concurrency = RESOLVE_CONCURRENCY, deadHosts = null } = {}) {
    const profile = resolveSite(site || baseUrl);
    this.site = profile;
    this.baseUrl = String(site ? profile.baseUrl : baseUrl).replace(/\/+$/, '');
    this.cookieJar = new CookieJar();
    this.cache = new TtlCache({ ttlMs: cacheTtlMs });
    this.concurrency = concurrency;
    this.deadHosts = new Set(deadHosts || KNOWN_DEPRIORITIZED_HOSTS);
    this.loadedDeadHosts = false;
  }

  async loadDeadHosts() {
    if (this.loadedDeadHosts) return;
    this.loadedDeadHosts = true;
    for (const file of [DEAD_HOSTS_FILE, join(process.cwd(), 'data', 'dead-hosts.json')]) {
      try {
        const raw = await readFile(file, 'utf8');
        const parsed = JSON.parse(raw);
        for (const host of Object.keys(parsed?.hosts || {})) this.deadHosts.add(host.toLowerCase());
        break;
      } catch { /* optional file */ }
    }
  }

  hostScore(url = '') {
    let host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch { return 0; }
    if (this.deadHosts.has(host)) return -100;
    if (DOWNLOAD_HOST_RE.test(url)) return -50;
    return 0;
  }

  allowPrivate(url = '') {
    try {
      const target = new URL(url);
      const base = new URL(this.baseUrl);
      return target.hostname === base.hostname || ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
    } catch { return false; }
  }

  /** Fetch HTML for an on-site path with shared cookies + caching. */
  async getHtml(path, { cache = true, timeoutMs } = {}) {
    const url = /^https?:\/\//i.test(path) ? path : `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    if (cache) {
      const hit = this.cache.get(url);
      if (hit) return { html: hit, url, cached: true };
    }
    const res = await fetchSitePage(url, {
      cookieJar: this.cookieJar,
      referer: `${this.baseUrl}/`,
      baseUrl: this.baseUrl,
      timeoutMs,
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status || 0} fetching ${url}${res.blocked ? ` (${res.blocked})` : ''}`);
      err.status = res.status;
      err.blocked = res.blocked;
      throw err;
    }
    const html = res.text();
    if (cache) this.cache.set(url, html);
    return { html, url: res.finalUrl || url, cached: false };
  }

  /** The theme renders rails and schedule on /home; some sites put them on /. */
  async getHome() {
    let page;
    try { page = await this.getHtml(this.site.homePath || '/home'); }
    catch { page = await this.getHtml(this.site.homeFallbackPath || '/'); }
    return { url: page.url, ...parseHome(page.html, this.baseUrl) };
  }

  async search(query, page = 1) {
    const path = this.site.searchPath
      ? this.site.searchPath(query, page)
      : (page > 1
        ? `/s?q=${encodeURIComponent(query)}&page=${page}`
        : `/s?q=${encodeURIComponent(query)}`);
    const { html } = await this.getHtml(path);
    return { query, ...parseSearch(html, this.baseUrl) };
  }

  async getSeries(slug) {
    const { html, url } = await this.getHtml(`/series/${encodeSlug(slug)}/`);
    return { url, ...parseSeries(html, this.baseUrl, slug) };
  }

  /** The theme's AJAX season fragment: /series/<slug>/season/<n> -> bare <li> nodes. */
  async getSeasonEpisodes(slug, season) {
    const { html } = await this.getHtml(`/series/${encodeSlug(slug)}/season/${season}`);
    return parseEpisodes(html, this.baseUrl).map(episode => ({ ...episode, seasonNumber: Number(season) }));
  }

  async getEpisode(slug, { resolve = false, timeoutMs = EMBED_TIMEOUT_MS, apiBase = '', cookie = '' } = {}) {
    const { html, url } = await this.getHtml(`/episode/${encodeSlug(slug)}/`);
    const parsed = parseEpisode(html, this.baseUrl, slug);
    if (!resolve) return { url, ...parsed };
    return this.resolveEpisodeData({ url, ...parsed }, { timeoutMs, apiBase, cookie });
  }

  async getCatalog(page = 1) {
    const path = page > 1 ? `/series/page/${page}/` : '/series/';
    const { html } = await this.getHtml(path);
    return { page, ...parseListing(html, this.baseUrl) };
  }

  async getCategory(path, page = 1) {
    const clean = String(path || '').replace(/^\/+|\/+$/g, '');
    const url = page > 1 ? `/category/${clean}/page/${page}/` : `/category/${clean}/`;
    const { html } = await this.getHtml(url);
    return { category: clean, ...parseListing(html, this.baseUrl) };
  }

  async getLetter(letter, page = 1) {
    const clean = String(letter || '').trim().toLowerCase().slice(0, 1);
    const url = page > 1 ? `/letter/${clean}/page/${page}/` : `/letter/${clean}/`;
    const { html } = await this.getHtml(url);
    return { letter: clean, ...parseListing(html, this.baseUrl) };
  }

  async getMovies(page = 1) {
    const url = page > 1 ? `/movies/page/${page}/` : '/movies/';
    const { html } = await this.getHtml(url);
    return { page, ...parseListing(html, this.baseUrl) };
  }

  async resolveLink(url, { referer = null, cookie = '', ua = '', timeoutMs = EMBED_TIMEOUT_MS } = {}) {
    await this.loadDeadHosts();
    return resolveEmbed(url, {
      referer: referer || `${this.baseUrl}/`,
      cookie,
      ua,
      timeoutMs,
      allowPrivate: this.allowPrivate(url),
    });
  }

  /**
   * Resolve every iframe server and download mirror of an episode, rank them
   * by likelihood of actual playback, and attach playable URLs for every row.
   */
  async resolveEpisodeData(episode, { timeoutMs = EMBED_TIMEOUT_MS, apiBase = '', cookie = '' } = {}) {
    await this.loadDeadHosts();
    const raw = [
      ...(episode.servers || []).map(server => ({ ...server, originalUrl: server.originalUrl || server.url })),
      ...(episode.downloads || []).map(download => ({ ...download, originalUrl: download.originalUrl || download.url })),
    ];
    const seen = new Set();
    const unique = raw.filter(item => {
      if (!item.originalUrl || seen.has(item.originalUrl)) return false;
      seen.add(item.originalUrl);
      return true;
    });

    const resolved = await mapWithConcurrency(unique, this.concurrency, async server => {
      const result = await resolveEmbed(server.originalUrl, {
        referer: server.referer || episode.url || `${this.baseUrl}/`,
        cookie,
        timeoutMs,
        allowPrivate: this.allowPrivate(server.originalUrl),
      });
      // Never advertise a URL as "working" without a live Range pre-flight
      // check: dead download hosts and bot-walled CDNs must not appear ready.
      const verified = result.status === 'resolved'
        ? await verifyResolvedMedia(result, {
          episodeUrl: episode.url || `${this.baseUrl}/`,
          cookie: result.cookie || cookie,
          ua: result.userAgent || undefined,
          allowPrivate: url => this.allowPrivate(url),
        })
        : {
          status: result.status, blockedBy: result.blockedBy,
          videoUrl: null, mediaUrls: [], probe: null,
        };
      return { server, result: { ...result, ...verified } };
    });

    const servers = resolved.map(({ server, result }, index) => {
      const streamReferer = (result.referer && !looksLikeMedia(result.referer))
        ? result.referer : result.iframeSrc || server.originalUrl;
      const streamUrl = result.videoUrl && apiBase
        ? `${apiBase}/stream?url=${encodeURIComponent(result.videoUrl)}`
          + `&referer=${encodeURIComponent(streamReferer)}`
          + (result.cookie ? `&cookie=${encodeURIComponent(result.cookie)}` : '')
          + (result.userAgent ? `&ua=${encodeURIComponent(result.userAgent)}` : '')
        : null;
      const playUrl = apiBase
        ? `${apiBase}/player?url=${encodeURIComponent(server.originalUrl)}`
        : `/player?url=${encodeURIComponent(server.originalUrl)}`;
      const embedUrl = apiBase
        ? `${apiBase}/player/embed?url=${encodeURIComponent(server.originalUrl)}`
        : `/player/embed?url=${encodeURIComponent(server.originalUrl)}`;
      const working = result.status === 'resolved';
      const embeddable = working || (result.status !== 'dead' && result.status !== 'unreachable'
        && (!!result.iframeSrc || (server.type === 'embed' && result.ok)));
      const hostScore = this.hostScore(server.originalUrl);
      return {
        index: index + 1,
        number: server.number || index + 1,
        name: server.name || 'Server',
        language: server.language || (server.languages || []).join(', ') || 'Default',
        languages: server.languages || detectedLanguagesFallback(server.language),
        quality: server.quality || '',
        originalUrl: server.originalUrl,
        videoUrl: result.videoUrl,
        mediaUrls: result.mediaUrls,
        iframeSrc: result.iframeSrc,
        streamUrl,
        playUrl,
        embedUrl,
        status: result.status,
        blockedBy: result.blockedBy,
        probe: result.probe,
        via: result.via,
        type: server.type || 'embed',
        playback: working ? 'stream' : embeddable ? 'iframe' : 'download',
        working,
        rank: (working ? 100 : embeddable ? 50 : 0) + hostScore + (server.type === 'embed' ? 5 : 0),
      };
    });

    servers.sort((a, b) => b.rank - a.rank || a.index - b.index);
    servers.forEach((server, i) => { server.priority = i + 1; });

    return {
      ...episode,
      servers,
      stats: {
        totalServers: servers.length,
        resolved: servers.filter(s => s.status === 'resolved').length,
        playable: servers.filter(s => s.working || s.playback === 'iframe').length,
        blocked: servers.filter(s => s.status === 'blocked').length,
        dead: servers.filter(s => s.status === 'dead').length,
      },
    };
  }
}

/**
 * Verify resolved media URLs with a tiny Range request before publishing them
 * as playable. Returns the first URL that actually serves media, or a precise
 * downgraded status (blocked / dead / unreachable) when all candidates fail.
 */
async function verifyResolvedMedia(result, { episodeUrl, cookie = '', ua = '', allowPrivate }) {
  const candidates = (result.mediaUrls || []).filter(Boolean).slice(0, 2);
  if (!candidates.length) {
    return { status: 'unreachable', blockedBy: result.blockedBy || null, videoUrl: null, mediaUrls: [], probe: null };
  }
  const referer = result.referer || result.iframeSrc || episodeUrl;
  const probes = await Promise.all(candidates.map(url => probeMediaUrl(url, {
    referer,
    cookie: cookie || result.cookie || '',
    ua,
    allowPrivate: allowPrivate(url),
    timeoutMs: 4000,
  }).catch(err => ({ ok: false, status: 0, blockedBy: null, reason: err?.message || 'probe failed' }))));

  const okIndex = probes.findIndex(p => p.ok);
  if (okIndex >= 0) {
    return {
      status: 'resolved',
      blockedBy: null,
      videoUrl: candidates[okIndex],
      mediaUrls: [candidates[okIndex]],
      probe: { ...probes[okIndex], checked: candidates.length },
    };
  }
  const blocked = probes.find(p => p.blockedBy);
  const notFound = probes.find(p => p.status === 404 || p.status === 410);
  const status = blocked ? 'blocked' : notFound ? 'dead' : 'unreachable';
  return {
    status,
    blockedBy: blocked?.blockedBy || result.blockedBy || null,
    videoUrl: null,
    mediaUrls: [],
    probe: {
      ok: false,
      status: probes[0]?.status || 0,
      blockedBy: blocked?.blockedBy || null,
      reason: probes[0]?.reason || 'probe failed',
      checked: candidates.length,
    },
  };
}

function detectedLanguagesFallback(language) {
  if (!language) return [];
  return String(language).split(/[\s,–—-]+/).filter(Boolean);
}
