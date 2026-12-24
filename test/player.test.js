import test from 'node:test';
import assert from 'node:assert/strict';
import { embedProxyHtml, playerHtml, videoPlayerHtml } from '../src/player.js';

test('videoPlayerHtml uses hls.js for HLS and native src for mp4', () => {
  const hls = videoPlayerHtml({
    videoUrl: 'https://cdn.example/master.m3u8',
    apiBase: 'https://api.example',
    referer: 'https://player.example/e/1',
  });
  assert.match(hls, /hls\.js/);
  assert.match(hls, /Hls\.isSupported/);
  assert.match(hls, /api\.example\/stream\?url=https%3A%2F%2Fcdn\.example%2Fmaster\.m3u8/);

  const mp4 = videoPlayerHtml({ videoUrl: 'https://cdn.example/video.mp4' });
  assert.doesNotMatch(mp4, /hls\.js/);
  assert.match(mp4, /https:\/\/cdn\.example\/video\.mp4/);
});

test('embedProxyHtml removes framing walls, rewrites nested iframes and boosts play', () => {
  const html = `<html><head><meta http-equiv="Content-Security-Policy" content="frame-ancestors 'none'">
<meta http-equiv="X-Frame-Options" content="DENY"><base href="https://wrong.example/"></head>
<body><iframe data-src="/player/abc" sandbox="allow-scripts"></iframe>
<div class="overlay">Click to play</div></body></html>`;
  const out = embedProxyHtml(html, 'https://embed.example/watch/123', { apiBase: 'https://api.example' });
  assert.doesNotMatch(out, /Content-Security-Policy|X-Frame-Options|wrong\.example/);
  assert.match(out, /<base href="https:\/\/embed\.example\/">/);
  assert.match(out, /src="https:\/\/api\.example\/player\/embed\?url=https%3A%2F%2Fembed\.example%2Fplayer%2Fabc"/);
  assert.doesNotMatch(out, /sandbox=/);
  assert.match(out, /setInterval\(clean/);
});

test('playerHtml renders multi-server failover UI and single-url iframe', () => {
  const page = playerHtml({
    title: 'BLACK TORCH 1x12',
    apiBase: 'https://api.example',
    servers: [
      { name: 'Ruby', working: true, streamUrl: 'https://api.example/stream?url=m3u8', originalUrl: 'https://rubystm.com/e/abc.html', language: 'Hindi', quality: '1080p' },
      { name: 'Ravok', working: false, originalUrl: 'https://ravok.buzz/video/xyz', embedUrl: 'https://api.example/player/embed?url=xyz' },
    ],
  });
  assert.match(page, /failOver/);
  assert.match(page, /tbPlayServer/);
  assert.match(page, /Ruby/);
  assert.match(page, /Ravok/);
  assert.match(page, /hls\.js/);

  const single = playerHtml({ url: 'https://embed.example/x', apiBase: 'https://api.example' });
  assert.match(single, /<iframe src="https:\/\/api\.example\/player\/embed\?url=/);
});
