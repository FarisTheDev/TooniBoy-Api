/**
 * Optional headless/headed browser fallback for JS-driven player pages and
 * Cloudflare JS / Managed challenges. Supports both Playwright and Puppeteer
 * (tried in that order), with a persistent user profile so cf_clearance
 * cookies survive across requests.
 *
 * Cloudflare binds cf_clearance to the solving browser's TLS fingerprint, so
 * media must be extracted inside that same browser after the challenge — not
 * replayed through Node fetch. Both packages are imported lazily and only when
 * BROWSER_FALLBACK=1, keeping the Vercel deployment zero-dependency.
 */

import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  BROWSER_CHALLENGE_WAIT_MS, BROWSER_FALLBACK, BROWSER_HEADLESS, BROWSER_PATH,
  BROWSER_PROFILE_DIR, BROWSER_USER_AGENT, EMBED_TIMEOUT_MS,
} from './config.js';
import { extractIframeUrls, extractMediaUrls } from './embed.js';

const BROWSER_MEDIA_RE = /\.(?:mp4|m3u8|mkv|webm|mov|m4v)(?:$|[?#])|\/(?:hls|stream|manifest|playlist)\/[^?#]*\.(?:ts|m4s|aac)(?:$|[?#])/i;

const CHROME_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-blink-features=AutomationControlled',
  '--disable-features=IsolateOrigins,site-per-process',
];

const PLAY_SELECTORS = ['.play-btn', '[class*=play]', 'button', 'video'];

function cookiesToHeader(cookies = []) {
  return cookies.map(c => `${c.name}=${c.value}`).join('; ');
}

function hasClearance(cookies = []) {
  return cookies.some(c => /^(?:cf_clearance|__cf_bm)$/i.test(c.name));
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Wait for a Cloudflare JS/Managed challenge to issue cf_clearance. */
async function waitForChallenge(getCookies, timeoutMs) {
  const deadline = Date.now() + Math.max(1000, Math.min(BROWSER_CHALLENGE_WAIT_MS, timeoutMs));
  while (Date.now() < deadline) {
    const cookies = await getCookies().catch(() => []);
    if (hasClearance(cookies)) return cookies;
    await sleep(400);
  }
  return getCookies().catch(() => []);
}

/** Pick the best media URL from browser network requests and rendered HTML. */
function collectMedia(mediaRequests, htmlPages) {
  const found = new Set(mediaRequests.filter(u => BROWSER_MEDIA_RE.test(u)));
  for (const { url, text } of htmlPages) {
    for (const candidate of extractMediaUrls(text, url)) {
      if (BROWSER_MEDIA_RE.test(candidate)) found.add(candidate);
    }
  }
  return [...found].find(u => /\.m3u8|\.mp4/i.test(u)) || [...found][0] || null;
}

/** Follow one embedded player iframe inside the browser (same TLS/clearance). */
function firstPlayerIframe(htmlPages, targetUrl) {
  for (const { url, text } of htmlPages) {
    for (const iframe of extractIframeUrls(text, url)) {
      if (!BROWSER_MEDIA_RE.test(iframe)) return iframe;
    }
  }
  return null;
}

/** Try Playwright with a persistent context; return null if unavailable. */
async function solveWithPlaywright(targetUrl, { referer, timeoutMs, profileDir }) {
  let playwright;
  try { ({ chromium: playwright } = await import('playwright')); }
  catch { return null; }

  const options = {
    headless: BROWSER_HEADLESS,
    executablePath: BROWSER_PATH || undefined,
    userAgent: BROWSER_USER_AGENT,
    args: CHROME_ARGS,
    extraHTTPHeaders: referer ? { Referer: referer } : {},
  };
  let context;
  try {
    if (profileDir) await mkdir(profileDir, { recursive: true });
    context = profileDir
      ? await playwright.launchPersistentContext(profileDir, options)
      : await (await playwright.launch(options)).newContext(options);
    const page = context.pages?.()[0] || await context.newPage();
    const mediaRequests = [];
    const htmlPages = [];
    const record = req => {
      const u = typeof req.url === 'function' ? req.url() : req.url();
      if (BROWSER_MEDIA_RE.test(u) && !mediaRequests.includes(u)) mediaRequests.push(u);
    };
    page.on('request', record);
    page.on('response', async resp => {
      const ct = resp.headers?.()?.['content-type'] || '';
      if (/html/i.test(ct) || resp.url() === targetUrl) {
        htmlPages.push({ url: resp.url(), text: await resp.text().catch(() => '') });
      }
    });

    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      const cookies = await waitForChallenge(() => context.cookies(), Math.min(timeoutMs, BROWSER_CHALLENGE_WAIT_MS));
      if (hasClearance(cookies)) {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs }).catch(() => {});
      }
      for (const selector of PLAY_SELECTORS) {
        try {
          const el = page.locator(selector).first();
          if (await el.count()) await el.click({ timeout: 1500, force: true });
        } catch { /* keep going */ }
      }
      await page.waitForTimeout(Math.min(4000, timeoutMs / 4));

      // Inspect frames and optionally follow one iframe player inside the browser.
      for (const frame of page.frames()) {
        const text = await frame.content().catch(() => '');
        if (text) htmlPages.push({ url: frame.url() || targetUrl, text });
      }
      const iframe = collectMedia(mediaRequests, htmlPages) ? null : firstPlayerIframe(htmlPages, targetUrl);
      if (iframe) {
        await page.goto(iframe, { waitUntil: 'domcontentloaded', timeout: timeoutMs }).catch(() => {});
        await page.waitForTimeout(Math.min(4000, timeoutMs / 4));
        for (const frame of page.frames()) {
          const text = await frame.content().catch(() => '');
          if (text) htmlPages.push({ url: frame.url() || iframe, text });
        }
      }
    } catch { /* page may have redirected directly to media */ }

    return {
      engine: 'playwright',
      media: collectMedia(mediaRequests, htmlPages),
      html: htmlPages.map(p => p.text).join('\n'),
      cookies: cookiesToHeader(await context.cookies().catch(() => [])),
      userAgent: BROWSER_USER_AGENT,
    };
  } catch {
    return null;
  } finally {
    await context?.close().catch(() => {});
  }
}

/** Try Puppeteer with a persistent userDataDir; return null if unavailable. */
async function solveWithPuppeteer(targetUrl, { referer, timeoutMs, profileDir }) {
  let puppeteer;
  try {
    const mod = await import('puppeteer');
    puppeteer = mod.default || mod;
  } catch { return null; }

  let browser;
  try {
    if (profileDir) await mkdir(profileDir, { recursive: true });
    browser = await puppeteer.launch({
      headless: BROWSER_HEADLESS,
      executablePath: BROWSER_PATH || undefined,
      userDataDir: profileDir || undefined,
      args: CHROME_ARGS,
    });
    const page = await browser.newPage();
    await page.setUserAgent(BROWSER_USER_AGENT);
    if (referer) await page.setExtraHTTPHeaders({ Referer: referer });
    const mediaRequests = [];
    const htmlPages = [];
    page.on('request', req => {
      const u = req.url();
      if (BROWSER_MEDIA_RE.test(u) && !mediaRequests.includes(u)) mediaRequests.push(u);
    });
    page.on('response', async resp => {
      const ct = resp.headers()['content-type'] || '';
      if (/html/i.test(ct) || resp.url() === targetUrl) {
        htmlPages.push({ url: resp.url(), text: await resp.text().catch(() => '') });
      }
    });

    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      const cookies = await waitForChallenge(() => page.cookies(targetUrl), Math.min(timeoutMs, BROWSER_CHALLENGE_WAIT_MS));
      if (hasClearance(cookies)) {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs }).catch(() => {});
      }
      for (const selector of PLAY_SELECTORS) {
        try {
          const el = await page.$(selector);
          if (el) await el.click();
        } catch { /* keep going */ }
      }
      await sleep(Math.min(4000, timeoutMs / 4));

      for (const frame of page.frames()) {
        const text = await frame.content().catch(() => '');
        if (text) htmlPages.push({ url: frame.url() || targetUrl, text });
      }
      const iframe = collectMedia(mediaRequests, htmlPages) ? null : firstPlayerIframe(htmlPages, targetUrl);
      if (iframe) {
        await page.goto(iframe, { waitUntil: 'domcontentloaded', timeout: timeoutMs }).catch(() => {});
        await sleep(Math.min(4000, timeoutMs / 4));
        for (const frame of page.frames()) {
          const text = await frame.content().catch(() => '');
          if (text) htmlPages.push({ url: frame.url() || iframe, text });
        }
      }
    } catch { /* page may have redirected directly to media */ }

    return {
      engine: 'puppeteer',
      media: collectMedia(mediaRequests, htmlPages),
      html: htmlPages.map(p => p.text).join('\n'),
      cookies: cookiesToHeader(await page.cookies(targetUrl).catch(() => [])),
      userAgent: BROWSER_USER_AGENT,
    };
  } catch {
    return null;
  } finally {
    await browser?.close().catch(() => {});
  }
}

/**
 * Resolve a JS-driven player with Playwright first, then Puppeteer.
 * Returns `{ engine, media, html, cookies, userAgent }` or null on failure.
 */
export async function solveWithBrowser(targetUrl, { referer = '', timeoutMs = EMBED_TIMEOUT_MS } = {}) {
  if (!BROWSER_FALLBACK) return null;
  const profileDir = BROWSER_PROFILE_DIR ? resolve(BROWSER_PROFILE_DIR) : '';
  const budget = Math.max(timeoutMs, BROWSER_CHALLENGE_WAIT_MS + 8000);
  for (const solver of [solveWithPlaywright, solveWithPuppeteer]) {
    const result = await solver(targetUrl, { referer, timeoutMs: budget, profileDir });
    if (result) return result;
  }
  return null;
}
