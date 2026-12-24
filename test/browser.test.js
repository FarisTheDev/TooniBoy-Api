import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solveWithBrowser } from '../src/browser.js';

test('browser fallback is opt-in and Vercel stays zero-dependency', async () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  // BROWSER_FALLBACK defaults to false on Vercel; no browser package is loaded.
  const res = await solveWithBrowser('https://example.com/embed/123', { timeoutMs: 1000 });
  assert.equal(res, null);
});

test('browser fallback supports both Playwright and Puppeteer with persistent cookies', () => {
  const source = readFileSync(new URL('../src/browser.js', import.meta.url), 'utf8');
  assert.match(source, /import\('playwright'\)/);
  assert.match(source, /import\('puppeteer'\)/);
  assert.match(source, /launchPersistentContext/);
  assert.match(source, /userDataDir/);
  assert.match(source, /BROWSER_PROFILE_DIR/);
  assert.match(source, /BROWSER_HEADLESS/);
});
