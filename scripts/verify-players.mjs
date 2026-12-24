#!/usr/bin/env node
/**
 * Verify that players actually start media (not just that links were scraped).
 *
 *   node scripts/verify-players.mjs --api http://localhost:3000
 *   node scripts/verify-players.mjs --slug black-torch-1x12 --write-dead
 *   node scripts/verify-players.mjs --backend puppeteer --limit 10 --write-dead
 *
 * HTTP backend: confirms /stream returns playable bytes/playlist instead of a
 * challenge wall. Puppeteer backend: loads each player in headless Chrome and
 * watches its network for real media requests (m3u8/mp4/segments).
 * Exit 0 = every sampled episode had at least one working server.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const flag = (name, fallback = undefined) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : fallback;
};
const many = name => argv.reduce((acc, arg, i) => (arg === `--${name}` && argv[i + 1] ? [...acc, argv[i + 1]] : acc), []);

const api = String(flag('api', process.env.API_URL || 'http://localhost:3000')).replace(/\/+$/, '');
const limit = Number(flag('limit', '6')) || 6;
const backend = String(flag('backend', 'http'));
const writeDead = Boolean(flag('write-dead'));
const slugs = many('slug');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const deadFile = join(root, 'data', 'dead-hosts.json');

const MEDIA_RE = /\.(?:m3u8|mp4|m4s|webm|mkv|mpd)(?:$|[?#])|\/(?:hls|stream|seg|segment|video|media)\/[^?#]*\.(?:ts|aac)(?:$|[?#])|application\/vnd\.apple\.mpegurl/i;
const hostOf = value => { try { return new URL(value).hostname.toLowerCase(); } catch { return ''; } };
const slugOf = value => String(value ?? '').trim().replace(/\/+$/, '').split('/').pop() || '';

async function getJson(path) {
  const res = await fetch(api + path, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`GET ${path} -> HTTP ${res.status}`);
  return res.json();
}

async function discoverSlugs() {
  if (slugs.length) return slugs.slice(0, limit);
  const home = await getJson('/home');
  const data = home.data || home;
  const rows = [...(data.latestEpisodes || []), ...(data.media || []), ...(data.latestSeries || [])];
  const found = rows.map(row => row.url || '').filter(url => /\/episode\//i.test(url)).map(slugOf);
  if (!found.length) throw new Error('No episode slugs found on /home; pass --slug <slug>');
  return [...new Set(found)].slice(0, limit);
}

async function verifyHttp(server) {
  if (!server.streamUrl) return { verdict: 'no-stream', host: hostOf(server.originalUrl) };
  try {
    const res = await fetch(server.streamUrl, {
      headers: { Range: 'bytes=0-1023' },
      signal: AbortSignal.timeout(15_000),
    });
    const contentType = res.headers.get('content-type') || '';
    const sample = res.ok ? await res.text() : '';
    if (res.status === 404 || res.status === 410) return { verdict: 'gone', host: hostOf(server.originalUrl) };
    if (res.status >= 500) return { verdict: 'error', host: hostOf(server.originalUrl) };
    if (res.ok && (/mpegurl|octet-stream|video\//i.test(contentType) || /^#EXTM3U/.test(sample))) {
      return { verdict: 'playing', host: hostOf(server.originalUrl) };
    }
    return { verdict: `http-${res.status}`, host: hostOf(server.originalUrl) };
  } catch {
    return { verdict: 'net-error', host: hostOf(server.originalUrl) };
  }
}

async function verifyPuppeteer(server) {
  const { default: puppeteer } = await import('puppeteer');
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    let media = false;
    page.on('request', req => { if (MEDIA_RE.test(req.url())) media = true; });
    page.on('response', res => {
      if (MEDIA_RE.test(res.url()) && res.status() < 400) media = true;
    });
    await page.goto(`${api}/player?slug=${encodeURIComponent(server._slug)}`, { waitUntil: 'domcontentloaded', timeout: 20_000 });
    await page.waitForTimeout(12_000);
    return { verdict: media ? 'playing' : 'no-media', host: hostOf(server.originalUrl) };
  } catch {
    return { verdict: 'net-error', host: hostOf(server.originalUrl) };
  } finally {
    await browser.close();
  }
}

async function main() {
  const sample = await discoverSlugs();
  const failedHosts = new Map();
  let episodesWithPlayers = 0;

  for (const slug of sample) {
    const body = await getJson(`/episode/${encodeURIComponent(slug)}?resolve=1`);
    const servers = (body.data?.servers || []).map(s => ({ ...s, _slug: slug }));
    const checks = await Promise.all(servers.map(server =>
      backend === 'puppeteer' ? verifyPuppeteer(server) : verifyHttp(server)
    ));
    const working = checks.filter(c => c.verdict === 'playing').length;
    if (working) episodesWithPlayers += 1;
    console.log(`${slug}: ${working}/${servers.length} working`);
    servers.forEach((server, i) => {
      console.log(`  ${checks[i].verdict.padEnd(12)} ${server.name} (${hostOf(server.originalUrl)})`);
      if (/^(?:gone|error|no-media|html-no-media)$/.test(checks[i].verdict)) {
        failedHosts.set(checks[i].host, (failedHosts.get(checks[i].host) || 0) + 1);
      }
    });
  }

  if (writeDead) {
    let existing = { generatedAt: null, generator: 'scripts/verify-players.mjs', hosts: {} };
    try { existing = JSON.parse(await readFile(deadFile, 'utf8')); } catch { /* new file */ }
    for (const [host, failures] of failedHosts) {
      if (failures >= 2) existing.hosts[host] = { failures, detectedAt: new Date().toISOString(), backend };
    }
    existing.generatedAt = new Date().toISOString();
    await mkdir(dirname(deadFile), { recursive: true });
    await writeFile(deadFile, JSON.stringify(existing, null, 2) + '\n');
    console.log(`Updated ${deadFile}`);
  }

  console.log(`\n${episodesWithPlayers}/${sample.length} episodes had at least one working player.`);
  process.exitCode = episodesWithPlayers === sample.length ? 0 : 1;
}

main().catch(err => {
  console.error(`[verify-players] ${err.message}`);
  process.exitCode = 2;
});
