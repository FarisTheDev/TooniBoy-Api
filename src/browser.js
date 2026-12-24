/**
 * Optional headless/headed browser fallback for JS-driven player pages and
 * Cloudflare JS challenges. Supports both Playwright and Puppeteer (tried in
 * that order), with a persistent user profile so cf_clearance cookies survive
 * across requests.
 *
 * Both packages are imported lazily and only when BROWSER_FALLBACK=1 — the
 * Vercel deployment stays zero-dependency and never loads a browser.
 */

import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  BROWSER_FALLBACK, BROWSER_HEADLESS, BROWSER_PATH, BROWSER_PROFILE_DIR,
  BROWSER_USER_AGENT, EMBED_TIMEOUT_MS,
} from './config.js';
const BROWSER_MEDIA_RE = /\.(?:mp4|m3u8|mkv|webm|mov|m4v)(?:$|[?#])|\/(?:hls|stream|manifest|playlist)\/[^?#]*\.(?:ts|m4s|aac)(?:$|[?#])/i;

const CHROME_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-blink-features=AutomationControlled',
];

const PLAY_SELECTORS = ['.play-btn', '[class*=play]', 'button', 'video'];

function cookiesToHeader(cookies = []) {
  return cookies.map(c => `${c.name}=${c.value}`).join('; ');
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
    const media = [];
    page.on('request', req => {
      const u = typeof req.url === 'function' ? req.url() : req.url();
      if (BROWSER_MEDIA_RE.test(u) && !media.includes(u)) media.push(u);
    });
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      for (const selector of PLAY_SELECTORS) {
        try {
          const el = page.locator(selector).first();
          if (await el.count()) await el.click({ timeout: 1500, force: true });
        } catch { /* keep going */ }
      }
      await page.waitForTimeout(Math.min(4000, timeoutMs / 2));
    } catch { /* page may have redirected directly to media */ }
    const cookies = cookiesToHeader(await context.cookies().catch(() => []));
    return {
      engine: 'playwright',
      media: media.find(u => /\.m3u8|\.mp4/i.test(u)) || null,
      cookies,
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
    const media = [];
    page.on('request', req => {
      const u = req.url();
      if (BROWSER_MEDIA_RE.test(u) && !media.includes(u)) media.push(u);
    });
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      for (const selector of PLAY_SELECTORS) {
        try {
          const el = await page.$(selector);
          if (el) await el.click();
        } catch { /* keep going */ }
      }
      await new Promise(r => setTimeout(r, Math.min(4000, timeoutMs / 2)));
    } catch { /* page may have redirected directly to media */ }
    const cookies = cookiesToHeader(await page.cookies(targetUrl).catch(() => []));
    return {
      engine: 'puppeteer',
      media: media.find(u => /\.m3u8|\.mp4/i.test(u)) || null,
      cookies,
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
 * Returns `{ engine, media, cookies, userAgent }` or null on failure.
 */
export async function solveWithBrowser(targetUrl, { referer = '', timeoutMs = EMBED_TIMEOUT_MS } = {}) {
  if (!BROWSER_FALLBACK) return null;
  const profileDir = BROWSER_PROFILE_DIR ? resolve(BROWSER_PROFILE_DIR) : '';
  for (const solver of [solveWithPlaywright, solveWithPuppeteer]) {
    const result = await solver(targetUrl, { referer, timeoutMs, profileDir });
    if (result) return result;
  }
  return null;
}
