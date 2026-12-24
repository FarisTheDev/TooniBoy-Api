import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  extractIframeUrls, extractMediaUrls, extractPackedConfigMedia, extractScriptRedirect,
  mediaUrlsFromJson, playerUrlCandidates, resolveEmbed, unpackPackedScripts,
} from '../src/embed.js';

test('extractIframeUrls reads lazy attributes and excludes widgets', () => {
  const html = `
    <iframe src="about:blank"></iframe>
    <iframe src="https://www.facebook.com/plugins/like.php"></iframe>
    <iframe data-src="//ravok.buzz/video/abc" loading="lazy"></iframe>
    <iframe data-lazy-src="https://vidstreaming.xyz/v/xyz"></iframe>`;
  assert.deepEqual(extractIframeUrls(html, 'https://tooniboy.xyz/'), [
    'https://ravok.buzz/video/abc',
    'https://vidstreaming.xyz/v/xyz',
  ]);
});

test('extractMediaUrls finds mp4/m3u8 in markup and scripts', () => {
  const html = `<video src="https://cdn.example/a.mp4"></video>
    <script>var cfg={file:"https:\\/\\/cdn.example\\/hls\\/master.m3u8?t=1\\u0026k=2"};</script>`;
  const urls = extractMediaUrls(html, 'https://embed.example/');
  assert.ok(urls.includes('https://cdn.example/a.mp4'));
  assert.ok(urls.includes('https://cdn.example/hls/master.m3u8?t=1&k=2'));
  assert.equal(urls[0], 'https://cdn.example/a.mp4');
});

/** Build a small Dean Edwards-packed config carrying `file src="<url>"`. */
function makePacked(url) {
  const escaped = url.replace(/:/g, '\\:').replace(/\//g, '\\/');
  return `eval(function(p,a,c,k,e,d){e=function(c){return c.toString(36)};
if(!''.replace(/^/,String)){while(c--)d[c.toString(a)]=k[c]||c.toString(a)}
k=[function(e){return d[e]}];e=function(){return'\\w+'};c=1};
while(c--){if(k[c])p=p.replace(new RegExp('\\b'+e(c)+'\\b','g'),k[c])}
return p}('0="2"',62,3,'file|src|${escaped}'.split('|'),0,{}))`;
}

test('unpackPackedScripts decodes Dean Edwards packed JW configs without eval', () => {
  const decoded = unpackPackedScripts(makePacked('https://cdn.example/hls/v.m3u8'));
  assert.match(decoded, /file\s*=\s*"https:\/\/cdn\.example\/hls\/v\.m3u8"/);
  assert.deepEqual(extractPackedConfigMedia(decoded, 'https://embed.example/'), ['https://cdn.example/hls/v.m3u8']);
});

test('extractScriptRedirect and mediaUrlsFromJson', () => {
  assert.equal(extractScriptRedirect("<script>window.location.href='https://mirror.example/x'</script>", 'https://a.example/'), 'https://mirror.example/x');
  assert.equal(extractScriptRedirect('<meta http-equiv="refresh" content="0;url=/next">', 'https://a.example/'), 'https://a.example/next');
  const urls = mediaUrlsFromJson({ status: 'ok', data: { file: 'https://cdn.example/v.mp4', nested: { streamUrl: '//cdn.example/m.m3u8' } } }, 'https://a.example/');
  assert.deepEqual(urls, ['https://cdn.example/v.mp4', 'https://cdn.example/m.m3u8']);
});

test('playerUrlCandidates derives player paths from download hosts', () => {
  assert.ok(playerUrlCandidates('https://rubystm.com/d/1twcfs4iruhg.html')
    .includes('https://rubystm.com/e/1twcfs4iruhg.html'));
  assert.ok(playerUrlCandidates('https://vidmoly.me/dl/zvewl7njnpvg')
    .includes('https://vidmoly.me/e/zvewl7njnpvg'));
  assert.equal(playerUrlCandidates('https://unknown.example/x')[0], 'https://unknown.example/x');
});

test('resolveEmbed walks nested iframes, JS redirects and packed configs', async t => {

  const server = createServer((req, res) => {
    const routes = {
      '/wrap': '<iframe data-src="/inner" loading="lazy"></iframe>',
      '/inner': `<script>${makePacked(`${base}/media/movie.m3u8`)}</script>`,
      '/js': `<script>window.location.href='/media/movie.m3u8'</script>`,
      '/dead': '<h1>Sorry, this video has been removed</h1>',
      '/cloudflare': '<html><head><title>Just a moment...</title></head><body>cf-chl-opt</body></html>',
      '/media/movie.m3u8': '#EXTM3U\n#EXT-X-VERSION:3\nseg1.ts\n',
    };
    if (req.url === '/cloudflare') { res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare' }); res.end(routes[req.url]); return; }
    if (routes[req.url]) { res.writeHead(200, { 'Content-Type': req.url.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'text/html' }); res.end(routes[req.url]); return; }
    res.writeHead(404); res.end('not found');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise(resolve => server.close(resolve)));

  const nested = await resolveEmbed(`${base}/wrap`, { allowPrivate: true, timeoutMs: 6000 });
  assert.equal(nested.status, 'resolved');
  assert.equal(nested.videoUrl, `${base}/media/movie.m3u8`);
  assert.equal(nested.hops, 2);

  const js = await resolveEmbed(`${base}/js`, { allowPrivate: true, timeoutMs: 6000 });
  assert.equal(js.status, 'resolved');

  const dead = await resolveEmbed(`${base}/dead`, { allowPrivate: true, timeoutMs: 6000 });
  assert.equal(dead.status, 'dead');

  const blocked = await resolveEmbed(`${base}/cloudflare`, { allowPrivate: true, timeoutMs: 6000, retries: 0 });
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.blockedBy, 'cloudflare');
});
