import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { assertPublicUrl, classifyUpstreamBlock, CookieJar, fetchWithWalls } from '../src/http.js';
import { isMediaUrl, probeMediaUrl, proxyStream, rewriteM3u8 } from '../src/stream.js';

test('isMediaUrl accepts media files and HLS paths', () => {
  assert.equal(isMediaUrl('https://cdn.example/hls/master.m3u8?token=1'), true);
  assert.equal(isMediaUrl('https://cdn.example/video.mp4'), true);
  assert.equal(isMediaUrl('https://cdn.example/index.html'), false);
});

test('rewriteM3u8 rewrites segments, variant playlists, keys and maps', () => {
  const playlist = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-KEY:METHOD=AES-128,URI="enc.key",IV=0x1234
#EXT-X-MAP:URI="init.mp4"
#EXT-X-MEDIA:TYPE=AUDIO,URI="audio.m3u8"
#EXT-X-STREAM-INF:BANDWIDTH=1000000
720p/index.m3u8
seg1.ts`;
  const out = rewriteM3u8(playlist, 'https://cdn.example/hls/master.m3u8', 'https://api.example', 'https://player.example/e/abc');
  assert.match(out, /URI="https:\/\/api\.example\/stream\?url=https%3A%2F%2Fcdn\.example%2Fhls%2Fenc\.key/);
  assert.match(out, /URI="https:\/\/api\.example\/stream\?url=https%3A%2F%2Fcdn\.example%2Fhls%2Finit\.mp4/);
  assert.match(out, /URI="https:\/\/api\.example\/stream\?url=https%3A%2F%2Fcdn\.example%2Fhls%2Faudio\.m3u8/);
  assert.match(out, /https:\/\/api\.example\/stream\?url=https%3A%2F%2Fcdn\.example%2Fhls%2F720p%2Findex\.m3u8/);
  assert.match(out, /https:\/\/api\.example\/stream\?url=https%3A%2F%2Fcdn\.example%2Fhls%2Fseg1\.ts/);
  assert.match(out, /#EXT-X-KEY:METHOD=AES-128/);
});

test('assertPublicUrl rejects private networks, credentials and non-http schemes', async () => {
  await assert.rejects(() => assertPublicUrl('http://127.0.0.1/media.mp4'));
  await assert.rejects(() => assertPublicUrl('http://10.0.0.5/media.mp4'));
  await assert.rejects(() => assertPublicUrl('file:///etc/passwd'));
  await assert.rejects(() => assertPublicUrl('https://user:pass@cdn.example/v.mp4'));
  const ok = await assertPublicUrl('https://github.com/v.mp4');
  assert.equal(ok.hostname, 'github.com');
  const allowed = await assertPublicUrl('http://127.0.0.1/media.mp4', { allowPrivate: true });
  assert.equal(allowed.hostname, '127.0.0.1');
});

test('classifyUpstreamBlock and CookieJar', () => {
  assert.equal(classifyUpstreamBlock(403, 'text/html', '<title>Just a moment...</title>', { get: () => 'cloudflare' }), 'cloudflare');
  assert.equal(classifyUpstreamBlock(429, 'text/plain', 'slow down', { get: () => '' }), 'rate-limit');
  assert.equal(classifyUpstreamBlock(200, 'text/html', '<h1>All good</h1>', { get: () => '' }), null);
  const jar = new CookieJar();
  jar.absorb(['cf_clearance=abc123; Path=/; HttpOnly', 'session=xyz; Path=/'], 'https://embed.example/x');
  assert.equal(jar.header('https://embed.example/y'), 'cf_clearance=abc123; session=xyz');
  assert.equal(jar.header('https://other.example/y'), '');
});

test('proxyStream relays Range bytes and rewrites HLS, never piping challenge HTML', async t => {
  const server = createServer((req, res) => {
    if (req.url === '/stream/master.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end('#EXTM3U\nseg1.ts\n');
      return;
    }
    if (req.url === '/stream/chunk.ts') {
      res.writeHead(206, { 'Content-Type': 'video/mp2t', 'Content-Range': 'bytes 0-3/100', 'Accept-Ranges': 'bytes' });
      res.end(Buffer.from([0x47, 0x40, 0x11, 0x10]));
      return;
    }
    res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare' });
    res.end('<title>Just a moment...</title>cf-chl-opt');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise(resolve => server.close(resolve)));

  const playlist = await proxyStream(`${base}/stream/master.m3u8`, { base: 'https://api.example', allowPrivate: true });
  assert.equal(playlist.ok, true);
  assert.match(playlist.body, /#EXTM3U\nhttps:\/\/api\.example\/stream\?url=/);
  assert.equal(playlist.headers['Access-Control-Allow-Origin'], '*');

  const chunk = await proxyStream(`${base}/stream/chunk.ts`, { base: 'https://api.example', allowPrivate: true, range: 'bytes=0-3' });
  assert.equal(chunk.ok, true);
  assert.equal(chunk.status, 206);
  assert.deepEqual(chunk.body, Buffer.from([0x47, 0x40, 0x11, 0x10]));

  const blocked = await proxyStream(`${base}/stream/blocked.ts`, { base: 'https://api.example', allowPrivate: true });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.blockedBy, 'cloudflare');
});

test('probeMediaUrl validates real media and rejects 404s and HTML bot walls', async t => {
  const server = createServer((req, res) => {
    assert.match(req.headers.range || '', /^bytes=/);
    if (req.url === '/master.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      res.end('#EXTM3U\n#EXT-X-VERSION:3\nseg.ts\n');
      return;
    }
    if (req.url === '/chunk.ts') {
      res.writeHead(206, { 'Content-Type': 'video/mp2t' });
      res.end(Buffer.from([0x47, 0x40, 0x11, 0x10]));
      return;
    }
    if (req.url === '/missing.mp4') {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      res.end('<h1>404 Not Found</h1>');
      return;
    }
    res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare' });
    res.end('<title>Just a moment...</title>cf-chl-opt');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise(resolve => server.close(resolve)));

  const playlist = await probeMediaUrl(`${base}/master.m3u8`, { allowPrivate: true });
  assert.equal(playlist.ok, true);
  assert.equal(playlist.status, 200);

  const chunk = await probeMediaUrl(`${base}/chunk.ts`, { allowPrivate: true });
  assert.equal(chunk.ok, true);
  assert.equal(chunk.status, 206);

  const dead = await probeMediaUrl(`${base}/missing.mp4`, { allowPrivate: true });
  assert.equal(dead.ok, false);
  assert.equal(dead.status, 404);
  assert.equal(dead.blockedBy, null);

  const wall = await probeMediaUrl(`${base}/wall.m3u8`, { allowPrivate: true });
  assert.equal(wall.ok, false);
  assert.equal(wall.status, 403);
  assert.ok(wall.blockedBy);
});

test('buildRequestHeaders keeps Referer/Origin/Cookie ByteString-safe for Unicode slugs', async () => {
  const { buildRequestHeaders } = await import('../src/http.js');
  const headers = buildRequestHeaders({
    url: 'https://vidmoly.net/embed-abc.html',
    referer: 'https://tooniboy.xyz/episode/naruto-shippūden-19x400/',
    origin: 'https://tooniboy.xyz',
    cookie: 'lang=हिन्दी',
  });
  for (const value of Object.values(headers)) {
    assert.doesNotThrow(() => Buffer.from(value, 'latin1'), 'header must be ByteString-safe');
    assert.equal(/[^\x20-\x7E]/.test(value), false);
  }
  assert.match(headers.Referer, /naruto-shipp%C5%ABden-19x400/);
});
