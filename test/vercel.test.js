import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import handler from '../api/index.js';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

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

test('vercel.json routes every path to the Node serverless function without a static build', () => {
  assert.ok(vercel.rewrites.some(r => r.source === '/(.*)' && r.destination === '/api/index'));
  assert.ok(Number(vercel.functions?.['api/index.js']?.maxDuration) >= 60);
  // No framework / buildCommand / outputDirectory: Vercel must not run a static
  // build that looks for a missing `public` directory.
  assert.equal(vercel.framework, undefined);
  assert.equal(vercel.buildCommand, undefined);
  assert.equal(vercel.outputDirectory, undefined);
});

test('Vercel handler serves /health without starting an HTTP listener', async () => {
  const res = await invoke({ url: '/', headers: vercelHeaders });
  assert.equal(res.status, 200);
  assert.equal(res.headers['access-control-allow-origin'], '*');
  const body = JSON.parse(res.body);
  assert.equal(body.success, true);
  assert.equal(body.data.status, 'ok');
  assert.equal(body.data.baseUrl, 'https://tooniboy.xyz');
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
