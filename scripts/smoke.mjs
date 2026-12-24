#!/usr/bin/env node
/** Quick live smoke check: node scripts/smoke.mjs [apiBase] */
import { BASE_URL } from '../src/config.js';

const api = (process.argv[2] || process.env.API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const checks = [
  ['/health', body => body?.data?.status === 'ok'],
  ['/home', body => body?.success === true],
  ['/search?q=naruto', body => Array.isArray(body?.data?.results)],
];

let failed = 0;
for (const [path, validate] of checks) {
  try {
    const res = await fetch(api + path, { signal: AbortSignal.timeout(30_000) });
    const body = await res.json().catch(() => null);
    const ok = res.ok && validate(body);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${path} (HTTP ${res.status})`);
    if (!ok) failed += 1;
  } catch (err) {
    console.log(`FAIL ${path} (${err.message})`);
    failed += 1;
  }
}
console.log(`Upstream: ${BASE_URL}`);
process.exitCode = failed ? 1 : 0;
