import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const handler = require('../api/index.js');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const apiPkg = JSON.parse(readFileSync(new URL('../api/package.json', import.meta.url), 'utf8'));

function invoke({ url, method = 'GET', headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = Object.assign(new EventEmitter(), { url, method, headers });
    const res = {
      headersSent: false,
      statusCode: 0,
      writeHead(status, outHeaders = {}) {
        this.statusCode = status;
        this.outHeaders = outHeaders;
        this.headersSent = true;
        return this;
      },
      end(chunk) {
        const headers = Object.fromEntries(
          Object.entries(this.outHeaders || {}).map(([key, value]) => [key.toLowerCase(), value]),
        );
        resolve({ status: this.statusCode, headers, body: String(chunk ?? '') });
      },
    };
    handler(req, res).catch(reject);
  });
}

const vercelHeaders = {
  host: 'tooniboy-api.vercel.app',
  'x-forwarded-host': 'tooniboy-api.vercel.app',
  'x-forwarded-proto': 'https',
};

test('vercel.json routes every path to the self-contained CJS function without a static build', () => {
  assert.ok(vercel.rewrites.some(r => r.source === '/(.*)' && r.destination === '/api/index'));
  assert.ok(Number(vercel.functions?.['api/index.js']?.maxDuration) >= 60);
  assert.equal(vercel.framework, null);
  assert.equal(vercel.buildCommand, undefined);
  assert.equal(vercel.outputDirectory, undefined);
  assert.equal(pkg.main, 'api/index.js');
  assert.equal(apiPkg.type, 'commonjs');
  assert.doesNotMatch(pkg.scripts.start, /src\/server\.js/);
  assert.equal(typeof handler, 'function');
  assert.equal(handler.default, handler);
});

test('Vercel CJS handler serves /health as both module.exports and default', async () => {
  assert.equal(typeof handler.default, 'function');
  const res = await invoke({ url: '/', headers: vercelHeaders });
  assert.equal(res.status, 200);
  assert.equal(res.headers['access-control-allow-origin'], '*');
  const body = JSON.parse(res.body);
  assert.equal(body.success, true);
  assert.equal(body.data.status, 'ok');
  assert.equal(body.data.baseUrl, 'https://tooniboy.xyz');
});

test('Vercel handler tolerates /api prefix, __path and x-matched-path URL shapes', async () => {
  for (const req of [
    { url: '/api/health', headers: vercelHeaders },
    { url: '/api/index.js?__path=%2Fhealth', headers: vercelHeaders },
    { url: '/api/index.js', headers: { ...vercelHeaders, 'x-matched-path': '/health' } },
    { url: '/api/index.js', headers: { ...vercelHeaders, 'x-matched-path': '/api/index.js' } },
  ]) {
    const res = await invoke(req);
    assert.equal(res.status, 200, `failed for ${req.url} / ${req.headers['x-matched-path']}`);
    assert.equal(JSON.parse(res.body).data.status, 'ok');
  }
});

test('Vercel handler builds https URLs from the deployment host', async () => {
  const res = await invoke({ url: '/player?url=https%3A%2F%2Fembed.example%2Fx', headers: vercelHeaders });
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/html/);
  assert.match(res.body, /https:\/\/tooniboy-api\.vercel\.app\/player\/embed\?url=/);
  assert.match(res.headers['content-security-policy'], /frame-ancestors \*/);
});

test('Vercel handler answers CORS preflight and rejects unsafe methods', async () => {
  const preflight = await invoke({
    url: '/home', method: 'OPTIONS',
    headers: { ...vercelHeaders, 'access-control-request-headers': 'x-custom' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers['access-control-allow-origin'], '*');

  const post = await invoke({ url: '/home', method: 'POST', headers: vercelHeaders });
  assert.equal(post.status, 405);
});
