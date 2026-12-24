import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const fixture = name => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');

let upstream, api, base, apiBase;
let startServer, TooniboyScraper;

test.before(async () => {
  upstream = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    if (path === '/' || path === '/home') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fixture('home.html')); return; }
    if (path === '/s') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fixture('search.html')); return; }
    if (path === '/series/spy-x-family/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fixture('series.html')); return; }
    if (path === '/series/spy-x-family/season/1') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fixture('season.html')); return; }
    if (path === '/episode/black-torch-1x12/' || path === '/episode/naruto-shipp%C5%ABden-19x400/') {
      const html = fixture('episode.html')
        .replaceAll('https://rubystm.com/e/1twcfs4iruhg.html', `${base}/embed/ruby`)
        .replaceAll('https://rubystm.com/d/1twcfs4iruhg.html', `${base}/dl/ruby`)
        .replaceAll('https://ravok.buzz/video/438124b4c06f3a5caffab2c07863b617', `${base}/embed/ravok`)
        .replaceAll('https://vidstreaming.xyz/v/gbn1h0N2Ln05/', `${base}/embed/vidstreaming`)
        .replaceAll('https://filesforever.link/file/yjhunzs', `${base}/dl/filesforever`);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
      return;
    }
    if (path === '/dl/ruby') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><body><iframe src="${base}/media/master.m3u8"></iframe></body></html>`);
      return;
    }
    if (path === '/embed/ruby' || path === '/embed/ravok' || path === '/embed/vidstreaming') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><body><iframe src="${base}/media/master.m3u8"></iframe></body></html>`);
      return;
    }
    if (path === '/media/master.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end(`#EXTM3U\n${base}/media/seg1.ts\n`);
      return;
    }
    if (path === '/embed/clearance') {
      if (req.headers.cookie?.includes('cf_clearance=ok') && req.headers['user-agent'] === 'TestBrowserUA') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><iframe src="${base}/media/master.m3u8"></iframe></body></html>`);
      } else {
        res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare' });
        res.end('<title>Just a moment...</title>cf-chl-opt');
      }
      return;
    }
    if (path === '/embed/dead-video') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><body><iframe src="${base}/media/dead.m3u8"></iframe></body></html>`);
      return;
    }
    if (path === '/embed/walled') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><body><iframe src="${base}/media/walled.m3u8"></iframe></body></html>`);
      return;
    }
    if (path === '/media/dead.m3u8') {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<h1>404 Not Found</h1>');
      return;
    }
    if (path === '/media/walled.m3u8') {
      res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare' });
      res.end('<title>Just a moment...</title>cf-chl-opt');
      return;
    }
    if (path === '/media/seg1.ts') {
      res.writeHead(200, { 'Content-Type': 'video/mp2t' });
      res.end(Buffer.from([0x47, 0x40, 0x11, 0x10]));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/html' });
    res.end('<h1>404</h1>');
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${upstream.address().port}`;
  process.env.BASE_URL = base;
  ({ startServer } = await import('../src/server.js'));
  ({ TooniboyScraper } = await import('../src/scraper.js'));
  api = await startServer({ host: '127.0.0.1', port: 0 });
  apiBase = `http://127.0.0.1:${api.address().port}`;
});

test.after(async () => {
  await new Promise(resolve => api?.close(resolve));
  await new Promise(resolve => upstream?.close(resolve));
});

const get = async (path, opts = {}) => fetch(/^https?:\/\//i.test(path) ? path : apiBase + path, opts);

test('content endpoints return parsed anime data', async () => {
  const health = await (await get('/health')).json();
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.baseUrl, base);

  const home = await (await get('/home')).json();
  assert.equal(home.success, true);
  assert.equal(home.data.latestEpisodes.length, 2);
  assert.equal(home.data.schedule.monday[0].title, 'Naruto Shippuden');

  const search = await (await get('/search?q=naruto')).json();
  assert.equal(search.data.results.length, 2);

  const series = await (await get('/series/spy-x-family')).json();
  assert.equal(series.data.title, 'SPY x FAMILY');
  assert.equal(series.data.seasons.length, 2);

  const season = await (await get('/series/spy-x-family/season/1')).json();
  assert.equal(season.data.episodes.length, 2);
  assert.equal(season.data.episodes[0].episodeNumber, '2x1');
});

test('episode endpoint resolves every player and ranks working ones first', async () => {
  const res = await get('/episode/black-torch-1x12?resolve=1');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.title, 'BLACK TORCH 1x12');
  assert.ok(body.data.servers.length >= 3);
  assert.ok(body.stats.resolved >= 3, `expected >=3 resolved servers, got ${body.stats.resolved}`);
  assert.equal(body.data.servers[0].status, 'resolved');
  assert.match(body.data.servers[0].videoUrl, /\/media\/master\.m3u8$/);
  assert.match(body.data.servers[0].streamUrl, /\/stream\?url=/);
  assert.match(body.data.servers[0].playUrl, /\/player\?url=/);
  assert.equal(body.data.servers[0].working, true);
  // The streamUrl carries the real iframe page as Referer for hotlink checks.
  assert.match(decodeURIComponent(body.data.servers[0].streamUrl), /referer=.*\/embed\//);
});

test('embed, stream, player and proxy endpoints serve playable output', async () => {
  const embed = await (await get(`/embed?url=${encodeURIComponent(`${base}/embed/ruby`)}&json=1`)).json();
  assert.equal(embed.data.status, 'resolved');
  assert.equal(embed.data.videoUrl, `${base}/media/master.m3u8`);
  assert.match(embed.data.streamUrl, /\/stream\?url=/);

  const stream = await get(embed.data.streamUrl);
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get('access-control-allow-origin'), /\*/);
  const playlist = await stream.text();
  assert.match(playlist, /^#EXTM3U/);
  assert.match(playlist, /\/stream\?url=/);

  const segUrl = `http://127.0.0.1:${api.address().port}/stream?url=${encodeURIComponent(`${base}/media/seg1.ts`)}`;
  const seg = await get(segUrl);
  assert.deepEqual(Buffer.from(await seg.arrayBuffer()), Buffer.from([0x47, 0x40, 0x11, 0x10]));

  const player = await get('/player?slug=black-torch-1x12');
  assert.equal(player.status, 200);
  const playerHtml = await player.text();
  assert.match(playerHtml, /<iframe id="frame"/);
  assert.match(playerHtml, /failOver/);
  assert.match(playerHtml, /hls\.js/);
  assert.match(player.headers.get('content-security-policy'), /frame-ancestors \*/);

  const embedFrame = await get(`/player/embed?url=${encodeURIComponent(`${base}/embed/ruby`)}`);
  const frameHtml = await embedFrame.text();
  assert.match(frameHtml, /video/);
  assert.match(frameHtml, /\/stream\?url=/);
});

test('HTTP hygiene: CORS preflight, 405, 404 and SSRF guard', async () => {
  const options = await fetch(apiBase + '/home', { method: 'OPTIONS', headers: { 'Access-Control-Request-Headers': 'x-test' } });
  assert.equal(options.status, 204);
  assert.match(options.headers.get('access-control-allow-origin'), /\*/);

  assert.equal((await fetch(apiBase + '/home', { method: 'POST' })).status, 405);
  assert.equal((await get('/does-not-exist')).status, 404);

  const ssrf = await (await get('/stream?url=' + encodeURIComponent('http://169.254.169.254/latest/meta-data/'))).json();
  assert.equal(ssrf.success, false);
  assert.match(ssrf.error, /Private network/);
});

test('scraper client parses download-only fallback when no iframes exist', async () => {
  const parser = await import('../src/parsers.js');
  const parsed = parser.parseEpisode(`<a href="${base}/dl/ruby">Download</a>`, base, 'x-1x1');
  assert.equal(parsed.servers.length, 0);
  assert.equal(parsed.downloads.length, 1);
  const client = new TooniboyScraper({ baseUrl: base });
  const ep = await client.resolveEpisodeData({ ...parsed, url: `${base}/episode/x-1x1/`, apiBase: undefined });
  assert.equal(ep.servers.length, 1);
  assert.equal(ep.servers[0].originalUrl, `${base}/dl/ruby`);
  assert.equal(ep.servers[0].status, 'resolved');
  assert.equal(ep.servers[0].working, true);
});

test('episode endpoints send no-store so stale resolved flags are never cached', async () => {
  const ep = await get('/episode/black-torch-1x12?resolve=1');
  assert.equal(ep.status, 200);
  assert.match(ep.headers.get('cache-control'), /no-store/);
  const embed = await get(`/embed?url=${encodeURIComponent(`${base}/embed/ruby`)}&json=1`);
  assert.equal(embed.status, 200);
  assert.match(embed.headers.get('cache-control'), /no-store/);
});

test('dead and bot-walled media are downgraded by pre-flight probe, never marked working', async () => {
  const client = new TooniboyScraper({ baseUrl: base });
  const parsed = {
    url: `${base}/episode/x-1x1/`,
    servers: [
      { number: 1, name: 'filesforever', url: `${base}/embed/dead-video`, type: 'embed' },
      { number: 2, name: 'cloudflare-cdn', url: `${base}/embed/walled`, type: 'embed' },
      { number: 3, name: 'working', url: `${base}/embed/ruby`, type: 'embed' },
    ],
    downloads: [],
  };
  const ep = await client.resolveEpisodeData(parsed, { apiBase });
  const byName = Object.fromEntries(ep.servers.map(s => [s.name, s]));

  assert.equal(byName.filesforever.status, 'dead');
  assert.equal(byName.filesforever.working, false);
  assert.equal(byName.filesforever.streamUrl, null);
  assert.equal(byName.filesforever.probe.ok, false);

  assert.equal(byName['cloudflare-cdn'].status, 'blocked');
  assert.equal(byName['cloudflare-cdn'].working, false);
  assert.equal(byName['cloudflare-cdn'].streamUrl, null);
  assert.ok(byName['cloudflare-cdn'].blockedBy);

  assert.equal(byName.working.status, 'resolved');
  assert.equal(byName.working.working, true);
  assert.equal(byName.working.probe.ok, true);
  assert.match(byName.working.streamUrl, /\/stream\?url=/);

  assert.equal(ep.servers[0].name, 'working');
  assert.equal(ep.stats.resolved, 1);
  assert.equal(ep.stats.dead, 1);
  assert.equal(ep.stats.blocked, 1);
});

test('Unicode episode slugs stay percent-encoded and resolve servers', async () => {
  const res = await get('/episode/naruto-shipp%C5%ABden-19x400?resolve=1');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.slug, 'naruto-shipp%C5%ABden-19x400');
  assert.ok(body.stats.resolved >= 1, `expected >=1 resolved server, got ${body.stats.resolved}`);
});

test('embed and episode accept a clearance cookie and propagate it to streamUrl', async () => {
  const cookie = 'cf_clearance=demo123';
  const embed = await get(`/embed?url=${encodeURIComponent(`${base}/embed/ruby`)}&json=1&cookie=${encodeURIComponent(cookie)}`);
  assert.equal(embed.status, 200);
  const body = await embed.json();
  assert.equal(body.success, true);
  assert.match(decodeURIComponent(body.data.streamUrl), /cookie=cf_clearance%3Ddemo123|cookie=cf_clearance=demo123/);

  const ep = await get(`/episode/black-torch-1x12?resolve=1&cookie=${encodeURIComponent(cookie)}`);
  assert.equal(ep.status, 200);
  assert.equal((await ep.json()).success, true);
});

test('embed walk sends clearance cookie with the matching User-Agent', async () => {
  const url = `${base}/embed/clearance`;
  const blocked = await (await get(`/embed?url=${encodeURIComponent(url)}&json=1`)).json();
  assert.equal(blocked.data.status, 'blocked');

  const solved = await (await get(`/embed?url=${encodeURIComponent(url)}&json=1`
    + `&cookie=${encodeURIComponent('cf_clearance=ok')}&ua=${encodeURIComponent('TestBrowserUA')}`)).json();
  assert.equal(solved.data.status, 'resolved');
  assert.match(solved.data.videoUrl, /\/media\/master\.m3u8$/);
});
