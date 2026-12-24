var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// api/vercel-entry.js
var vercel_entry_exports = {};
__export(vercel_entry_exports, {
  default: () => vercel_entry_default
});
module.exports = __toCommonJS(vercel_entry_exports);

// src/server.js
var import_promises4 = require("node:fs/promises");
var import_node_path3 = require("node:path");

// src/config.js
var envNum = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
var envBool = (name, fallback = false) => {
  if (process.env[name] === void 0) return fallback;
  return /^(?:1|true|yes|on)$/i.test(process.env[name]);
};
var BASE_URL = (process.env.BASE_URL || "https://tooniboy.xyz").replace(/\/+$/, "");
var SITES = Object.freeze({
  tooniboy: {
    id: "tooniboy",
    name: "Tooniboy",
    baseUrl: "https://tooniboy.xyz",
    aliases: ["tooniboy", "tooniboy.xyz"],
    homePath: "/home",
    homeFallbackPath: "/",
    searchPath: (query, page = 1) => page > 1 ? `/s?q=${encodeURIComponent(query)}&page=${page}` : `/s?q=${encodeURIComponent(query)}`,
    titleSuffix: /(?:\||–|—|-)\s*(?:tooniboy|toonstream).*$/i
  },
  animesalt: {
    id: "animesalt",
    name: "Anime Salt",
    baseUrl: "https://animesalt.cx",
    aliases: ["animesalt", "animesalt.cx", "www.animesalt.cx"],
    homePath: "/",
    homeFallbackPath: "/",
    searchPath: (query, page = 1) => `/?s=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ""}`,
    titleSuffix: /(?:\||–|—|-)\s*anime\s*salt.*$/i
  }
});
var DEFAULT_SITE = (() => {
  const match = Object.values(SITES).find((site) => site.baseUrl === BASE_URL || site.aliases.some((alias) => alias === BASE_URL.replace(/^https?:\/\//i, "").replace(/\/+$/, "")));
  return match?.id || "tooniboy";
})();
function resolveSite(input = "", fallback = DEFAULT_SITE) {
  const raw = String(input || "").trim().toLowerCase().replace(/\/+$/, "");
  if (!raw) return { ...SITES[fallback] || SITES.tooniboy, baseUrl: BASE_URL };
  const normalized = raw.replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  for (const site of Object.values(SITES)) {
    if (site.id === normalized || site.aliases.some((alias) => alias.replace(/^www\./, "") === normalized)) {
      return { ...site, baseUrl: site.id === "tooniboy" ? BASE_URL : site.baseUrl };
    }
  }
  if (/^(?:\d{1,3}(?:\.\d{1,3}){3}|localhost|\[::1\]|(?:[\w-]+\.)+[a-z]{2,})(?::\d+)?$/.test(normalized)) {
    const baseUrl = (/^https?:\/\//i.test(raw) ? raw : `https://${normalized}`).replace(/\/+$/, "");
    return {
      id: normalized,
      name: normalized,
      baseUrl,
      aliases: [normalized],
      homePath: "/",
      homeFallbackPath: "/",
      searchPath: (query, page = 1) => `/?s=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ""}`,
      titleSuffix: /(?:\||–|—|-)\s*(?:tooniboy|toonstream|anime\s*salt).*$/i
    };
  }
  return { ...SITES[fallback] || SITES.tooniboy, baseUrl: BASE_URL };
}
var HOST = process.env.HOST || "0.0.0.0";
var PORT = envNum("PORT", 3e3);
var PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/+$/, "");
var TIMEOUT_MS = envNum("TIMEOUT_MS", 2e4);
var EMBED_TIMEOUT_MS = envNum("EMBED_TIMEOUT_MS", 12e3);
var STREAM_TIMEOUT_MS = envNum("STREAM_TIMEOUT_MS", 25e3);
var RESOLVE_CONCURRENCY = envNum("CONCURRENCY", 6);
var CACHE_TTL_MS = envNum("CACHE_TTL_MS", 3e5);
var MAX_RETRIES = envNum("MAX_RETRIES", 2);
var MAX_EMBED_HOPS = envNum("MAX_EMBED_HOPS", 4);
var HTTP_PROXY = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || "";
var FLARESOLVERR_URL = (process.env.FLARESOLVERR_URL || "").replace(/\/+$/, "");
var FLARESOLVERR_TIMEOUT_MS = envNum("FLARESOLVERR_TIMEOUT_MS", 45e3);
var BROWSER_FALLBACK = envBool("BROWSER_FALLBACK", false);
var BROWSER_PATH = process.env.PLAYWRIGHT_CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH || "";
var BROWSER_HEADLESS = envBool("BROWSER_HEADLESS", true);
var BROWSER_PROFILE_DIR = process.env.BROWSER_PROFILE_DIR || "";
var BROWSER_CHALLENGE_WAIT_MS = envNum("BROWSER_CHALLENGE_WAIT_MS", 15e3);
var DEFAULT_USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
];
var USER_AGENTS = process.env.USER_AGENTS ? process.env.USER_AGENTS.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_USER_AGENTS;
var BROWSER_USER_AGENT = process.env.BROWSER_USER_AGENT || USER_AGENTS[0];
var IFRAME_DENY_RE = /(?:facebook\.com\/plugins|platform\.twitter|recaptcha|google\.com\/(?:maps|recaptcha)|gravatar|disqus|doubleclick|googletagmanager|addthis|sharethis|youtube\.com\/embed\/about:blank)/i;
var DOWNLOAD_HOST_RE = /(?:filesforever|filesunny|vidmoly(?:\.me)?\/dl|openx\.xyz|blakiteapi|doodstream|dood\.li|streamtape|mixdrop)/i;
var KNOWN_DEPRIORITIZED_HOSTS = Object.freeze([
  "filesforever.link",
  "download.openx.xyz",
  "blakiteapi.xyz"
]);
var PLAYER_RULES = [
  {
    name: "ruby",
    match: /^https?:\/\/([^/]+\.)?rubystm\.com\/d\/([^/?#]+)/i,
    candidates: (url) => {
      const m = url.match(/^https?:\/\/([^/]+\.)?rubystm\.com\/d\/([^/?#]+)/i);
      const id = m[2].replace(/\.html$/i, "");
      return m ? [`https://${m[1] || ""}rubystm.com/e/${id}.html`, `https://${m[1] || ""}rubystm.com/${id}.html`] : [];
    }
  },
  {
    name: "vidmoly",
    match: /^https?:\/\/([^/]+\.)?vidmoly\.(me|to|net)\/dl\/([^/?#]+)/i,
    candidates: (url) => {
      const m = url.match(/^https?:\/\/([^/]+\.)?vidmoly\.(me|to|net)\/dl\/([^/?#]+)/i);
      return m ? [`https://${m[1] || ""}vidmoly.${m[2]}/e/${m[3]}`] : [];
    }
  },
  {
    name: "filesforever",
    match: /^https?:\/\/([^/]+\.)?filesforever\.link\/file\/([^/?#]+)/i,
    candidates: (url) => {
      const m = url.match(/^https?:\/\/([^/]+\.)?filesforever\.link\/file\/([^/?#]+)/i);
      return m ? [
        `https://${m[1] || ""}filesforever.link/embed/${m[2]}`,
        `https://${m[1] || ""}filesforever.link/e/${m[2]}`
      ] : [];
    }
  },
  {
    name: "openx",
    match: /^https?:\/\/download\.openx\.xyz\/\?v=([^&#]+)/i,
    candidates: (url) => {
      const m = url.match(/^https?:\/\/download\.openx\.xyz\/\?v=([^&#]+)/i);
      return m ? [`https://openx.xyz/embed/${m[1]}`, `https://download.openx.xyz/embed/?v=${m[1]}`] : [];
    }
  }
];
try {
  if (process.env.PLAYER_RULES_JSON) {
    const extra = JSON.parse(process.env.PLAYER_RULES_JSON);
    if (Array.isArray(extra)) {
      for (const rule of extra) {
        if (rule?.match && Array.isArray(rule.candidates)) {
          PLAYER_RULES.push({
            name: rule.name || "custom",
            match: new RegExp(rule.match, "i"),
            candidates: (url) => rule.candidates.map((tpl) => tpl.replace("$1", url))
          });
        }
      }
    }
  }
} catch {
}

// src/scraper.js
var import_promises3 = require("node:fs/promises");
var import_node_url = require("node:url");
var import_node_path2 = require("node:path");

// src/http.js
var import_node_child_process = require("node:child_process");
var import_promises = require("node:dns/promises");
var import_node_net = require("node:net");
var BROWSER_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,hi;q=0.7",
  "Accept-Encoding": "gzip, deflate, br",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Cache-Control": "max-age=0"
};
var CF_CHALLENGE_RE = /cf-chl-|_cf_chl_opt|challenge-platform|cf-turnstile|cf_clearance|just a moment\.\.\.|checking your browser|enable javascript and cookies to continue|attention required!|why have i been blocked|sorry, you have been blocked/i;
var CHALLENGE_RE = /verify you are (?:a )?(?:human|robot)|are you a robot|captcha|security check|unusual traffic|not a robot|please complete the security check/i;
var CF_STATUS = /* @__PURE__ */ new Set([403, 429, 503, 520, 521, 522, 523, 524]);
var RETRYABLE_STATUS = /* @__PURE__ */ new Set([408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);
var undiciFetch = null;
var proxyAgent = null;
var proxyInit = null;
function ensureProxy() {
  if (!HTTP_PROXY || process.env.VERCEL || proxyInit) return proxyInit;
  const spec = "undici";
  proxyInit = import(spec).then(({ fetch: fetchFn, ProxyAgent }) => {
    undiciFetch = fetchFn;
    proxyAgent = new ProxyAgent(HTTP_PROXY);
  }).catch(() => {
    console.warn('[http] HTTP_PROXY set but "undici" is not installed; ignoring proxy. Run: npm i undici');
  });
  return proxyInit;
}
function pickUserAgent(seed = 0) {
  return USER_AGENTS[Math.abs(seed) % USER_AGENTS.length] || USER_AGENTS[0];
}
function classifyUpstreamBlock(status, contentType = "", bodyText = "", headers = null) {
  const get = (name) => (typeof headers?.get === "function" ? headers.get(name) : "") || "";
  const server = get("server").toLowerCase();
  const mitigated = get("cf-mitigated").toLowerCase() === "challenge";
  const html2 = /html/i.test(contentType);
  const sample = String(bodyText).slice(0, 8192);
  if (mitigated) return "cloudflare";
  if (CF_STATUS.has(status) && server.includes("cloudflare")) return "cloudflare";
  if (html2 && CF_CHALLENGE_RE.test(sample)) return "cloudflare";
  if ((status === 403 || status === 503) && html2 && CHALLENGE_RE.test(sample)) return "challenge";
  if (status === 403 && html2) return "bot-wall";
  if (status === 429) return "rate-limit";
  if (status >= 200 && status < 300 && html2 && CHALLENGE_RE.test(sample)) return "challenge";
  return null;
}
function fetchSite(url, referer) {
  try {
    const target = new URL(url);
    const from = new URL(referer);
    if (target.origin === from.origin) return "same-origin";
    if (target.hostname === from.hostname || target.hostname.endsWith(`.${from.hostname}`) || from.hostname.endsWith(`.${target.hostname}`)) return "same-site";
    return "cross-site";
  } catch {
    return "cross-site";
  }
}
var asciiHeader = (value) => value == null ? value : String(value).replace(/[^\x20-\x7E]/g, (ch) => encodeURIComponent(ch));
function buildRequestHeaders({
  url,
  referer,
  origin,
  cookie,
  dest = "document",
  mode,
  ua,
  extra = {}
} = {}) {
  const headers = {
    ...BROWSER_HEADERS,
    "User-Agent": ua || pickUserAgent(),
    "Sec-Fetch-Dest": dest,
    "Sec-Fetch-Mode": mode || (dest === "document" ? "navigate" : "cors")
  };
  if (referer) {
    headers.Referer = asciiHeader(referer);
    headers["Sec-Fetch-Site"] = fetchSite(url, referer);
  } else {
    headers["Sec-Fetch-Site"] = "none";
  }
  if (origin) headers.Origin = asciiHeader(origin);
  if (cookie) headers.Cookie = asciiHeader(cookie);
  return { ...headers, ...Object.fromEntries(
    Object.entries(extra).map(([key, value]) => [key, asciiHeader(value)])
  ) };
}
var CookieJar = class {
  constructor() {
    this.hosts = /* @__PURE__ */ new Map();
  }
  absorb(setCookies = [], url = "") {
    let host = "";
    try {
      host = new URL(url).host;
    } catch {
      return;
    }
    const jar = this.hosts.get(host) || /* @__PURE__ */ new Map();
    for (const raw of setCookies) {
      const [pair] = String(raw).split(";");
      const idx = pair.indexOf("=");
      if (idx <= 0) continue;
      const name = pair.slice(0, idx).trim();
      const value = pair.slice(idx + 1).trim();
      if (name) jar.set(name, value);
    }
    if (jar.size) this.hosts.set(host, jar);
  }
  header(url = "") {
    let host = "";
    try {
      host = new URL(url).host;
    } catch {
      return "";
    }
    const jar = this.hosts.get(host);
    if (!jar?.size) return "";
    return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  }
};
var PRIVATE_IPV4_RE = /^(?:0\.|10\.|127\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.0\.0\.|192\.0\.2\.|192\.168\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|224\.|2[3-5]\d\.)/;
function isPrivateIp(address) {
  const ip = String(address || "").replace(/^\[|\]$/g, "");
  const family = (0, import_node_net.isIP)(ip);
  if (family === 4) return PRIVATE_IPV4_RE.test(ip);
  if (family === 6) {
    const lower = ip.toLowerCase();
    return lower === "::1" || lower === "::" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb") || lower.startsWith("::ffff:");
  }
  return false;
}
async function assertPublicUrl(raw, { allowPrivate = false } = {}) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid URL");
  }
  if (!/^https?:$/i.test(url.protocol)) throw new Error("Only http(s) URLs are allowed");
  if (url.username || url.password) throw new Error("URLs with embedded credentials are not allowed");
  if (allowPrivate) return url;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "metadata.google.internal") {
    throw new Error("Private network target rejected");
  }
  if ((0, import_node_net.isIP)(host)) {
    if (isPrivateIp(host)) throw new Error("Private network target rejected");
    return url;
  }
  let records = [];
  try {
    records = await (0, import_promises.lookup)(host, { all: true });
  } catch {
    throw new Error("DNS lookup failed");
  }
  if (!records.length || records.some((record) => isPrivateIp(record.address))) {
    throw new Error("Private network target rejected");
  }
  return url;
}
var sleep = (ms) => new Promise((resolve2) => setTimeout(resolve2, ms));
function readSetCookies(headers) {
  if (typeof headers.getSetCookie === "function") return headers.getSetCookie();
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}
async function solveWithFlareSolverr(targetUrl) {
  if (!FLARESOLVERR_URL) return null;
  try {
    const res = await fetch(`${FLARESOLVERR_URL}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd: "request.get", url: targetUrl, maxTimeout: FLARESOLVERR_TIMEOUT_MS }),
      signal: AbortSignal.timeout(FLARESOLVERR_TIMEOUT_MS + 3e3)
    });
    if (!res.ok) return null;
    const body = await res.json();
    if (body?.status !== "ok" || !body.solution) return null;
    return {
      html: body.solution.response || "",
      cookie: body.solution.cookies?.map((c) => `${c.name}=${c.value}`).join("; ") || "",
      userAgent: body.solution.userAgent || "",
      finalUrl: body.solution.url || targetUrl
    };
  } catch {
    return null;
  }
}
var CURL_FALLBACK = process.env.CURL_FALLBACK !== "0";
function curlReplay(url, headers, timeoutMs = TIMEOUT_MS, { method = "GET", body = void 0 } = {}) {
  if (!CURL_FALLBACK) return Promise.resolve(null);
  const args = [
    "-sS",
    "-i",
    "--compressed",
    "--max-redirs",
    "0",
    "--max-time",
    String(Math.max(2, Math.ceil(timeoutMs / 1e3)))
  ];
  if (method === "POST" && body != null) args.push("-X", "POST", "--data", String(body));
  for (const [key, value] of Object.entries(headers || {})) {
    if (/^(?:accept-encoding|host|connection|content-length|transfer-encoding)$/i.test(key)) continue;
    args.push("-H", `${key}: ${value}`);
  }
  args.push(url);
  return new Promise((resolve2) => {
    (0, import_node_child_process.execFile)(
      "curl",
      args,
      { encoding: "buffer", maxBuffer: 12 * 1024 * 1024, timeout: timeoutMs + 2e3 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve2(null);
          return;
        }
        const raw = Buffer.from(stdout);
        const crlf = raw.indexOf("\r\n\r\n");
        const lf = raw.indexOf("\n\n");
        const sep = crlf >= 0 ? crlf : lf;
        if (sep < 0) {
          resolve2(null);
          return;
        }
        const head = raw.subarray(0, sep).toString("utf8");
        const body2 = raw.subarray(sep + (crlf >= 0 ? 4 : 2));
        const lines = head.split(/\r?\n/);
        const status = Number(lines[0]?.match(/^HTTP\/\S+\s+(\d{3})/)?.[1] || 0);
        if (!status) {
          resolve2(null);
          return;
        }
        const responseHeaders = new Headers();
        const setCookies = [];
        for (const line of lines.slice(1)) {
          const idx = line.indexOf(":");
          if (idx <= 0) continue;
          const key = line.slice(0, idx).trim();
          const value = line.slice(idx + 1).trim();
          try {
            responseHeaders.append(key, value);
          } catch {
          }
          if (key.toLowerCase() === "set-cookie") setCookies.push(value);
        }
        const contentType = responseHeaders.get("content-type") || "";
        const blocked = classifyUpstreamBlock(status, contentType, body2.subarray(0, 8192).toString("utf8"), responseHeaders);
        resolve2({
          ok: status >= 200 && status < 300,
          status,
          blocked,
          setCookies,
          headers: responseHeaders,
          finalUrl: url,
          contentType,
          buffer: () => body2,
          text: () => body2.toString("utf8"),
          json: () => {
            try {
              return JSON.parse(body2.toString("utf8"));
            } catch {
              return null;
            }
          },
          error: null,
          via: "curl"
        });
      }
    );
  });
}
async function fetchWithWalls(url, {
  headers = {},
  referer = null,
  origin = null,
  dest = "document",
  cookie = "",
  cookieJar = null,
  timeoutMs = TIMEOUT_MS,
  retries = MAX_RETRIES,
  maxRedirects = 5,
  allowPrivate = false,
  flaresolverr = Boolean(FLARESOLVERR_URL),
  uaSeed = 0,
  ua = "",
  method = "GET",
  body = void 0
} = {}) {
  let current = url;
  let activeHeaders = headers;
  let activeReferer = referer;
  let activeOrigin = origin;
  let activeCookie = cookie;
  let lastError = null;
  for (let redirect = 0; redirect <= maxRedirects; redirect += 1) {
    let target;
    try {
      target = await assertPublicUrl(current, { allowPrivate });
    } catch (err) {
      return { ok: false, status: 0, blocked: null, setCookies: [], headers: null, finalUrl: current, buffer: () => Buffer.alloc(0), text: () => "", json: () => null, error: err.message };
    }
    let result = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const jarCookie = cookieJar?.header(target.toString()) || "";
      const combinedCookie = [activeCookie, jarCookie].filter(Boolean).join("; ") || void 0;
      const requestHeaders = buildRequestHeaders({
        url: target.toString(),
        referer: activeReferer,
        origin: activeOrigin,
        cookie: combinedCookie,
        dest,
        ua: ua || pickUserAgent(uaSeed + attempt),
        extra: activeHeaders
      });
      try {
        await ensureProxy();
        const options = {
          method,
          ...body != null ? { body } : {},
          headers: requestHeaders,
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs)
        };
        if (proxyAgent && undiciFetch) options.dispatcher = proxyAgent;
        const fetchFn = undiciFetch || fetch;
        const response = await fetchFn(target.toString(), options);
        const setCookies = readSetCookies(response.headers);
        cookieJar?.absorb(setCookies, target.toString());
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          if (location && redirect < maxRedirects) {
            try {
              current = new URL(location, target).toString();
              activeReferer = target.toString();
              activeOrigin = null;
              activeCookie = "";
              break;
            } catch {
              return { ok: false, status: response.status, blocked: null, setCookies, headers: response.headers, finalUrl: current, buffer: () => Buffer.alloc(0), text: () => "", json: () => null, error: "Bad redirect Location" };
            }
          }
          const redirectBody = Buffer.from(await response.arrayBuffer());
          return {
            ok: false,
            status: response.status,
            blocked: null,
            setCookies,
            headers: response.headers,
            finalUrl: target.toString(),
            buffer: () => redirectBody,
            text: () => redirectBody.toString("utf8"),
            json: () => null,
            error: "Redirect loop or missing Location"
          };
        }
        const buffer = Buffer.from(await response.arrayBuffer());
        const contentType = response.headers.get("content-type") || "";
        const blocked = classifyUpstreamBlock(response.status, contentType, buffer.subarray(0, 8192).toString("utf8"), response.headers);
        result = {
          ok: response.ok,
          status: response.status,
          blocked,
          setCookies,
          headers: response.headers,
          finalUrl: target.toString(),
          contentType,
          buffer: () => buffer,
          text: () => buffer.toString("utf8"),
          json: () => {
            try {
              return JSON.parse(buffer.toString("utf8"));
            } catch {
              return null;
            }
          },
          error: null
        };
        if (blocked && attempt === retries) {
          const replayed = await curlReplay(target.toString(), requestHeaders, timeoutMs, { method, body });
          if (replayed && !replayed.blocked) {
            cookieJar?.absorb(replayed.setCookies, replayed.finalUrl);
            return replayed;
          }
        }
        if (blocked && flaresolverr && attempt === retries) {
          const solved = await solveWithFlareSolverr(target.toString());
          if (solved) {
            if (solved.cookie) {
              cookieJar?.absorb([solved.cookie], target.toString());
              activeCookie = solved.cookie;
            }
            if (solved.userAgent) activeHeaders = { ...activeHeaders, "User-Agent": solved.userAgent };
            if (solved.html && !classifyUpstreamBlock(200, "text/html", solved.html)) {
              return {
                ok: true,
                status: 200,
                blocked: null,
                setCookies,
                headers: response.headers,
                finalUrl: solved.finalUrl,
                contentType: "text/html",
                buffer: () => Buffer.from(solved.html),
                text: () => solved.html,
                json: () => null,
                error: null,
                via: "flaresolverr"
              };
            }
          }
        }
        if (!blocked && (!RETRYABLE_STATUS.has(response.status) || attempt === retries)) return result;
        lastError = `HTTP ${response.status}${blocked ? ` (${blocked})` : ""}`;
      } catch (err) {
        lastError = err?.name === "TimeoutError" ? "timeout" : err?.message || "network error";
      }
      if (attempt < retries) {
        const backoff = Math.min(2e3, 250 * 2 ** attempt) + Math.floor(Math.random() * 250);
        await sleep(backoff);
      }
    }
    if (result && !RETRYABLE_STATUS.has(result.status)) return result;
  }
  return {
    ok: false,
    status: 0,
    blocked: null,
    setCookies: [],
    headers: null,
    finalUrl: current,
    contentType: "",
    buffer: () => Buffer.alloc(0),
    text: () => "",
    json: () => null,
    error: lastError || "request failed"
  };
}
function fetchSitePage(pathOrUrl, { cookieJar, referer, timeoutMs = TIMEOUT_MS, baseUrl = BASE_URL } = {}) {
  const url = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${baseUrl}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
  let allowPrivate = false;
  try {
    const host = new URL(baseUrl).hostname;
    allowPrivate = host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  } catch {
  }
  return fetchWithWalls(url, {
    cookieJar,
    referer: referer || `${baseUrl}/`,
    timeoutMs,
    allowPrivate
  });
}

// src/browser.js
var import_promises2 = require("node:fs/promises");
var import_node_path = require("node:path");
var BROWSER_MEDIA_RE = /\.(?:mp4|m3u8|mkv|webm|mov|m4v)(?:$|[?#])|\/(?:hls|stream|manifest|playlist)\/[^?#]*\.(?:ts|m4s|aac)(?:$|[?#])/i;
var CHROME_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-blink-features=AutomationControlled",
  "--disable-features=IsolateOrigins,site-per-process"
];
var PLAY_SELECTORS = [".play-btn", "[class*=play]", "button", "video"];
function cookiesToHeader(cookies = []) {
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}
function hasClearance(cookies = []) {
  return cookies.some((c) => /^(?:cf_clearance|__cf_bm)$/i.test(c.name));
}
var sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitForChallenge(getCookies, timeoutMs) {
  const deadline = Date.now() + Math.max(1e3, Math.min(BROWSER_CHALLENGE_WAIT_MS, timeoutMs));
  while (Date.now() < deadline) {
    const cookies = await getCookies().catch(() => []);
    if (hasClearance(cookies)) return cookies;
    await sleep2(400);
  }
  return getCookies().catch(() => []);
}
function collectMedia(mediaRequests, htmlPages) {
  const found = new Set(mediaRequests.filter((u) => BROWSER_MEDIA_RE.test(u)));
  for (const { url, text } of htmlPages) {
    for (const candidate of extractMediaUrls(text, url)) {
      if (BROWSER_MEDIA_RE.test(candidate)) found.add(candidate);
    }
  }
  return [...found].find((u) => /\.m3u8|\.mp4/i.test(u)) || [...found][0] || null;
}
function firstPlayerIframe(htmlPages, targetUrl) {
  for (const { url, text } of htmlPages) {
    for (const iframe of extractIframeUrls(text, url)) {
      if (!BROWSER_MEDIA_RE.test(iframe)) return iframe;
    }
  }
  return null;
}
async function solveWithPlaywright(targetUrl, { referer, timeoutMs, profileDir }) {
  let playwright;
  try {
    ({ chromium: playwright } = await import("playwright"));
  } catch {
    return null;
  }
  const options = {
    headless: BROWSER_HEADLESS,
    executablePath: BROWSER_PATH || void 0,
    userAgent: BROWSER_USER_AGENT,
    args: CHROME_ARGS,
    extraHTTPHeaders: referer ? { Referer: referer } : {}
  };
  let context;
  try {
    if (profileDir) await (0, import_promises2.mkdir)(profileDir, { recursive: true });
    context = profileDir ? await playwright.launchPersistentContext(profileDir, options) : await (await playwright.launch(options)).newContext(options);
    const page = context.pages?.()[0] || await context.newPage();
    const mediaRequests = [];
    const htmlPages = [];
    const record = (req) => {
      const u = typeof req.url === "function" ? req.url() : req.url();
      if (BROWSER_MEDIA_RE.test(u) && !mediaRequests.includes(u)) mediaRequests.push(u);
    };
    page.on("request", record);
    page.on("response", async (resp) => {
      const ct = resp.headers?.()?.["content-type"] || "";
      if (/html/i.test(ct) || resp.url() === targetUrl) {
        htmlPages.push({ url: resp.url(), text: await resp.text().catch(() => "") });
      }
    });
    try {
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
      const cookies = await waitForChallenge(() => context.cookies(), Math.min(timeoutMs, BROWSER_CHALLENGE_WAIT_MS));
      if (hasClearance(cookies)) {
        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs }).catch(() => {
        });
      }
      for (const selector of PLAY_SELECTORS) {
        try {
          const el = page.locator(selector).first();
          if (await el.count()) await el.click({ timeout: 1500, force: true });
        } catch {
        }
      }
      await page.waitForTimeout(Math.min(4e3, timeoutMs / 4));
      for (const frame of page.frames()) {
        const text = await frame.content().catch(() => "");
        if (text) htmlPages.push({ url: frame.url() || targetUrl, text });
      }
      const iframe = collectMedia(mediaRequests, htmlPages) ? null : firstPlayerIframe(htmlPages, targetUrl);
      if (iframe) {
        await page.goto(iframe, { waitUntil: "domcontentloaded", timeout: timeoutMs }).catch(() => {
        });
        await page.waitForTimeout(Math.min(4e3, timeoutMs / 4));
        for (const frame of page.frames()) {
          const text = await frame.content().catch(() => "");
          if (text) htmlPages.push({ url: frame.url() || iframe, text });
        }
      }
    } catch {
    }
    return {
      engine: "playwright",
      media: collectMedia(mediaRequests, htmlPages),
      html: htmlPages.map((p) => p.text).join("\n"),
      cookies: cookiesToHeader(await context.cookies().catch(() => [])),
      userAgent: BROWSER_USER_AGENT
    };
  } catch {
    return null;
  } finally {
    await context?.close().catch(() => {
    });
  }
}
async function solveWithPuppeteer(targetUrl, { referer, timeoutMs, profileDir }) {
  let puppeteer;
  try {
    const mod = await import("puppeteer");
    puppeteer = mod.default || mod;
  } catch {
    return null;
  }
  let browser;
  try {
    if (profileDir) await (0, import_promises2.mkdir)(profileDir, { recursive: true });
    browser = await puppeteer.launch({
      headless: BROWSER_HEADLESS,
      executablePath: BROWSER_PATH || void 0,
      userDataDir: profileDir || void 0,
      args: CHROME_ARGS
    });
    const page = await browser.newPage();
    await page.setUserAgent(BROWSER_USER_AGENT);
    if (referer) await page.setExtraHTTPHeaders({ Referer: referer });
    const mediaRequests = [];
    const htmlPages = [];
    page.on("request", (req) => {
      const u = req.url();
      if (BROWSER_MEDIA_RE.test(u) && !mediaRequests.includes(u)) mediaRequests.push(u);
    });
    page.on("response", async (resp) => {
      const ct = resp.headers()["content-type"] || "";
      if (/html/i.test(ct) || resp.url() === targetUrl) {
        htmlPages.push({ url: resp.url(), text: await resp.text().catch(() => "") });
      }
    });
    try {
      await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
      const cookies = await waitForChallenge(() => page.cookies(targetUrl), Math.min(timeoutMs, BROWSER_CHALLENGE_WAIT_MS));
      if (hasClearance(cookies)) {
        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs }).catch(() => {
        });
      }
      for (const selector of PLAY_SELECTORS) {
        try {
          const el = await page.$(selector);
          if (el) await el.click();
        } catch {
        }
      }
      await sleep2(Math.min(4e3, timeoutMs / 4));
      for (const frame of page.frames()) {
        const text = await frame.content().catch(() => "");
        if (text) htmlPages.push({ url: frame.url() || targetUrl, text });
      }
      const iframe = collectMedia(mediaRequests, htmlPages) ? null : firstPlayerIframe(htmlPages, targetUrl);
      if (iframe) {
        await page.goto(iframe, { waitUntil: "domcontentloaded", timeout: timeoutMs }).catch(() => {
        });
        await sleep2(Math.min(4e3, timeoutMs / 4));
        for (const frame of page.frames()) {
          const text = await frame.content().catch(() => "");
          if (text) htmlPages.push({ url: frame.url() || iframe, text });
        }
      }
    } catch {
    }
    return {
      engine: "puppeteer",
      media: collectMedia(mediaRequests, htmlPages),
      html: htmlPages.map((p) => p.text).join("\n"),
      cookies: cookiesToHeader(await page.cookies(targetUrl).catch(() => [])),
      userAgent: BROWSER_USER_AGENT
    };
  } catch {
    return null;
  } finally {
    await browser?.close().catch(() => {
    });
  }
}
async function solveWithBrowser(targetUrl, { referer = "", timeoutMs = EMBED_TIMEOUT_MS } = {}) {
  if (!BROWSER_FALLBACK) return null;
  const profileDir = BROWSER_PROFILE_DIR ? (0, import_node_path.resolve)(BROWSER_PROFILE_DIR) : "";
  const budget = Math.max(timeoutMs, BROWSER_CHALLENGE_WAIT_MS + 8e3);
  for (const solver of [solveWithPlaywright, solveWithPuppeteer]) {
    const result = await solver(targetUrl, { referer, timeoutMs: budget, profileDir });
    if (result) return result;
  }
  return null;
}

// src/html.js
var VOID_TAGS = /* @__PURE__ */ new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);
var ENTITY_MAP = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"',
  nbsp: "\xA0",
  copy: "\xA9",
  reg: "\xAE",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  hellip: "\u2026",
  bull: "\u2022",
  trade: "\u2122"
};
function decodeHtml(value = "") {
  return String(value).replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]+);?/gi, (entity, code) => {
    if (code[0] === "#") {
      const hex = code[1]?.toLowerCase() === "x";
      const number = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(number) || number < 0 || number > 1114111) return entity;
      try {
        return String.fromCodePoint(number);
      } catch {
        return entity;
      }
    }
    return ENTITY_MAP[code.toLowerCase()] ?? entity;
  });
}
function cleanText(value = "") {
  return decodeHtml(
    String(value ?? "").replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ").replace(/<[^>]*>/g, " ")
  ).replace(/[\u00a0\s]+/g, " ").trim();
}
function absolutizeUrl(raw, base = "") {
  const value = String(raw ?? "").trim().replace(/\\+u0026/gi, "&").replace(/\\+\//g, "/").replace(/&#x26;|&#0*38;/gi, "&").replace(/&#x3D;|&#0*61;/gi, "=").replace(/&amp;/gi, "&");
  if (!value || value.startsWith("#") || /^(?:javascript|data|mailto|about|blob|tel):/i.test(value)) return "";
  try {
    return new URL(value, base || void 0).toString();
  } catch {
    return "";
  }
}
function normalizeImage(url) {
  if (!url) return null;
  const value = String(url).trim();
  const absolute = value.startsWith("//") ? `https:${value}` : value;
  return absolute.replace(/([^:])\/{2,}/g, "$1/").replace(/\/w\d+\//g, "/w500/");
}
function parseAttributes(openTag) {
  const attrs = /* @__PURE__ */ Object.create(null);
  const body = openTag.replace(/^<\s*\/?\s*[a-z][\w:-]*/i, "").replace(/\/?>\s*$/, "");
  const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let match;
  while ((match = attrRe.exec(body)) !== null) {
    const value = decodeHtml(match[2] ?? match[3] ?? match[4] ?? "");
    const key = match[1].toLowerCase();
    attrs[key] = key === "href" ? value.replace(/\s+[a-z][\w-]*\s*=\s*$/i, "").trim() : value;
  }
  return attrs;
}
function parseHtml(html2) {
  const source = String(html2 ?? "");
  const root = {
    tag: "#root",
    attrs: /* @__PURE__ */ Object.create(null),
    parent: null,
    children: [],
    start: 0,
    openEnd: 0,
    closeStart: source.length,
    end: source.length
  };
  const stack = [root];
  const tagRe = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][^>]*>/gi;
  let match;
  while ((match = tagRe.exec(source)) !== null) {
    const token = match[0];
    if (token.startsWith("<!--") || /^<!/i.test(token)) continue;
    const tagMatch = token.match(/^<\s*(\/)?\s*([a-z][\w:-]*)/i);
    if (!tagMatch) continue;
    const closing = Boolean(tagMatch[1]);
    const tag = tagMatch[2].toLowerCase();
    if (closing) {
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tag !== tag) continue;
        stack[i].closeStart = match.index;
        stack[i].end = tagRe.lastIndex;
        stack.length = i;
        break;
      }
      continue;
    }
    const node = {
      tag,
      attrs: parseAttributes(token),
      parent: stack[stack.length - 1],
      children: [],
      start: match.index,
      openEnd: tagRe.lastIndex,
      closeStart: tagRe.lastIndex,
      end: tagRe.lastIndex
    };
    node.parent.children.push(node);
    if (tag === "script" || tag === "style") {
      const closingRe = new RegExp(`<\\/${tag}\\s*>`, "ig");
      closingRe.lastIndex = tagRe.lastIndex;
      const closingMatch = closingRe.exec(source);
      if (closingMatch) {
        node.closeStart = closingMatch.index;
        node.end = closingRe.lastIndex;
        tagRe.lastIndex = closingRe.lastIndex;
      } else {
        node.closeStart = source.length;
        node.end = source.length;
        tagRe.lastIndex = source.length;
      }
      continue;
    }
    if (!VOID_TAGS.has(tag) && !/\/\s*>$/.test(token)) stack.push(node);
  }
  for (let i = 1; i < stack.length; i += 1) {
    stack[i].closeStart = source.length;
    stack[i].end = source.length;
  }
  return root;
}
function descendants(node) {
  const found = [];
  const pending = [...node.children].reverse();
  while (pending.length) {
    const current = pending.pop();
    found.push(current);
    for (let i = current.children.length - 1; i >= 0; i -= 1)
      pending.push(current.children[i]);
  }
  return found;
}
function findNodeById(root, id) {
  return descendants(root).find((node) => node.attrs.id === id) ?? null;
}
function extractElements(html2, tags = null, options = {}) {
  const source = String(html2 ?? "");
  const root = parseHtml(source);
  const wanted = !tags || tags === "*" ? null : new Set((Array.isArray(tags) ? tags : [tags]).map((t) => String(t).toLowerCase()));
  return descendants(root).filter((node) => !wanted || wanted.has(node.tag)).map((node) => {
    const ancestors = [];
    if (options.includeAncestors) {
      let parent = node.parent;
      while (parent && parent !== root) {
        ancestors.push({
          tag: parent.tag,
          attrs: { ...parent.attrs },
          text: cleanText(source.slice(parent.start, parent.end)),
          html: source.slice(parent.start, parent.end),
          innerHtml: source.slice(parent.openEnd, parent.closeStart)
        });
        parent = parent.parent;
      }
    }
    return {
      tag: node.tag,
      attrs: { ...node.attrs },
      text: cleanText(source.slice(node.start, node.end)),
      html: source.slice(node.start, node.end),
      innerHtml: source.slice(node.openEnd, node.closeStart),
      start: node.start,
      end: node.end,
      ancestors
    };
  });
}
function extractLinks(html2, base = "") {
  const links = [];
  for (const match of String(html2 ?? "").matchAll(/<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi)) {
    const openEnd = match[0].indexOf(">") + 1;
    const attrs = parseAttributes(match[0].slice(0, openEnd));
    const href = attrs.href ? decodeHtml(attrs.href).replace(/\s+[a-z][\w-]*\s*=\s*$/i, "").trim() : "";
    const title = cleanText(match[1]) || attrs.title || attrs["aria-label"] || "";
    if (!href || /^\s*(?:#|javascript:)/i.test(href)) continue;
    links.push({
      href: base ? absolutizeUrl(href, base) : href,
      title: title.trim(),
      className: attrs.class || "",
      id: attrs.id || ""
    });
  }
  return links;
}
function extractTermLinks(html2, kind) {
  const pattern = kind === "categories" ? /(?:^|\s)(?:genres?|categories?|category-list|terms)(?:\s|$)/i : kind === "tags" ? /(?:^|\s)(?:tags?|tag-list)(?:\s|$)/i : kind === "directors" ? /(?:^|\s)(?:directors?|director-list)(?:\s|$)/i : /(?:^|\s)(?:cast|cast-lst|loadactor|actors?)(?:\s|$)/i;
  const candidates = extractElements(html2, ["span", "div", "ul", "li", "p", "section"]).filter((element) => pattern.test(`${element.attrs.class || ""} ${element.attrs.id || ""}`)).map((element) => extractLinks(element.innerHtml).filter((link) => link.title)).filter((links) => links.length).sort((a, b) => a.length - b.length);
  const seen = /* @__PURE__ */ new Set();
  return (candidates[0] ?? []).map((link) => ({ name: cleanText(link.title).replace(/\s+/g, " ").trim(), url: link.href })).filter((link) => link.name && !/^[\s,·|.&-]+$/.test(link.name)).filter((link) => !seen.has(link.name) && (seen.add(link.name), true));
}
function extractMetadata(classList = "") {
  const classes = String(classList);
  const pick = (re) => [...classes.matchAll(re)].map((m) => m[1].replace(/[-_]/g, " "));
  const contentType = /(?:^|\s)type-series(?:\s|$)/i.test(classes) ? "series" : /(?:^|\s)type-movies?(?:\s|$)/i.test(classes) ? "movie" : /(?:^|\s)type-episodes?(?:\s|$)/i.test(classes) ? "episode" : /(?:^|\s)type-post(?:\s|$)/i.test(classes) ? "post" : null;
  const year = classes.match(/(?:^|\s)annee-(\d+)(?:\s|$)/i);
  return {
    contentType,
    year: year?.[1] ?? null,
    categories: pick(/(?:^|\s)categ-([^\s]+)/gi),
    tags: pick(/(?:^|\s)tag-([^\s]+)/gi),
    cast: pick(/(?:^|\s)actor-([^\s]+)/gi),
    directors: pick(/(?:^|\s)director-([^\s]+)/gi),
    countries: pick(/(?:^|\s)country-([^\s]+)/gi)
  };
}
function parseMediaItem(html2, base = "") {
  const article = extractElements(html2, "article")[0] ?? extractElements(html2, ["div", "li"]).find(
    (node) => /(?:^|\s)(?:post-lst|post|card|item)(?:\s|$)/i.test(node.attrs.class || "") && /<a\b/i.test(node.html)
  );
  const id = article?.attrs.id || extractElements(html2, ["article", "div", "li"]).map((node) => node.attrs.id).find((value) => /^post-\d+$/.test(value || "")) || "";
  const classes = [
    extractElements(html2, "article")[0]?.attrs.class || "",
    ...extractElements(html2, ["div", "li"]).map((node) => node.attrs.class || "")
  ].join(" ");
  const meta = extractMetadata(classes);
  const links = extractLinks(html2, base || void 0);
  const link = links.find((item) => /\/(?:series|movies|episode)\//i.test(item.href)) || links[0];
  if (!link) return null;
  const imageNode = extractElements(html2, "img").find((node) => {
    const src = node.attrs["data-lazy-src"] || node.attrs["data-src"] || node.attrs["data-original"] || node.attrs.src;
    return src && !/^data:image\//i.test(src);
  });
  const imageSrc = imageNode && (imageNode.attrs["data-lazy-src"] || imageNode.attrs["data-src"] || imageNode.attrs["data-original"] || imageNode.attrs.src);
  const rating = cleanText(html2).match(/(?:TMDB|IMDb)\s*([\d.]+)/i)?.[1] ?? cleanText(html2).match(/\b([\d.]+)\s*(?:TMDB|IMDb)\b/i)?.[1] ?? null;
  const url = link.href.startsWith("/") && base ? absolutizeUrl(link.href, base) : link.href;
  const headingTitle = cleanText(extractElements(html2, ["h1", "h2", "h3", "h4"])[0]?.text || "");
  const altTitle = cleanText(imageNode?.attrs.alt || "").replace(/^image\s+/i, "");
  return {
    id: id || link.href.replace(/\/+$/, "").split("/").pop() || null,
    title: cleanText(link.title) || headingTitle || altTitle || "",
    image: normalizeImage(imageSrc ? absolutizeUrl(imageSrc, base) : null),
    imageAlt: imageNode?.attrs.alt || "",
    rating,
    url,
    categories: meta.categories,
    tags: meta.tags,
    cast: meta.cast.slice(0, 10),
    directors: meta.directors,
    countries: meta.countries,
    year: meta.year,
    contentType: meta.contentType
  };
}
function scoreGroup(nodes, root) {
  let score = nodes.length * 10;
  for (const node of nodes) {
    let ancestor = node.parent;
    while (ancestor && ancestor !== root && ancestor.tag !== "#root") {
      const marks = `${ancestor.attrs.class || ""} ${ancestor.attrs.id || ""}`;
      if (ancestor.tag === "aside" || /(?:sidebar|random|related|footer)/i.test(marks)) score -= 30;
      if (ancestor.tag === "main" || /(?:post-lst|results|catalog|grid|latest|content)/i.test(marks)) score += 20;
      ancestor = ancestor.parent;
    }
  }
  return score;
}
function mediaCardNodes(root, source) {
  return descendants(root).filter(
    (node) => node.tag === "article" && /(?:^|\s)(?:post-lst|post|card|item)(?:\s|$)/i.test(node.attrs.class || "") && /<a\b/i.test(source.slice(node.openEnd, node.closeStart))
  );
}
function bestMediaGroup(root, source) {
  const cards = mediaCardNodes(root, source);
  if (cards.length < 2) return cards;
  const byList = /* @__PURE__ */ new Map();
  for (const card of cards) {
    let ancestor = card.parent;
    while (ancestor && ancestor !== root && ancestor.tag !== "ul") ancestor = ancestor.parent;
    if (ancestor?.tag === "ul") {
      if (!byList.has(ancestor)) byList.set(ancestor, []);
      byList.get(ancestor).push(card);
    }
  }
  if (byList.size) {
    return [...byList.values()].sort((a, b) => scoreGroup(b, root) - scoreGroup(a, root))[0];
  }
  const byParent = /* @__PURE__ */ new Map();
  for (const card of cards) {
    if (!byParent.has(card.parent)) byParent.set(card.parent, []);
    byParent.get(card.parent).push(card);
  }
  return [...byParent.values()].sort((a, b) => scoreGroup(b, root) - scoreGroup(a, root))[0] ?? cards;
}
function scrapeMediaList(html2, containerId = null, base = "") {
  const root = parseHtml(html2);
  const scope = containerId ? findNodeById(root, containerId) : root;
  if (!scope) return [];
  const nodes = bestMediaGroup(scope, html2);
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const node of nodes) {
    const item = parseMediaItem(html2.slice(node.start, node.end), base);
    const key = item?.url || `${item?.title}|${item?.image}`;
    if (!item?.title || !item.url || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return items;
}
function scrapeChartItems(html2, base = "") {
  const nodes = extractElements(html2, ["div", "li"]).filter((node) => /(?:^|\s)chart-item(?:\s|$)/i.test(node.attrs.class || "") && /<a\b/i.test(node.html));
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const node of nodes) {
    const link = extractLinks(node.html, base).find((item) => /\/(?:series|movies|episode)\//i.test(item.href));
    const titleNode = extractElements(node.html, ["div", "h2", "h3", "h4"]).find((child) => /(?:^|\s)chart-title(?:\s|$)/i.test(child.attrs.class || ""));
    const imageNode = extractElements(node.html, "img").find((child) => {
      const src = child.attrs["data-src"] || child.attrs["data-lazy-src"] || child.attrs.src;
      return src && !/^data:image\//i.test(src);
    });
    const title = cleanText(titleNode?.text || link?.title || "") || cleanText(imageNode?.attrs.alt || "").replace(/^image\s+/i, "");
    const url = link ? link.href.startsWith("/") && base ? absolutizeUrl(link.href, base) : link.href : null;
    if (!title || !url || seen.has(url)) continue;
    seen.add(url);
    const rawImage = imageNode && (imageNode.attrs["data-src"] || imageNode.attrs["data-lazy-src"] || imageNode.attrs.src);
    items.push({
      id: url.replace(/\/+$/, "").split("/").pop() || null,
      title,
      image: normalizeImage(rawImage ? absolutizeUrl(rawImage, base) : null),
      imageAlt: imageNode?.attrs.alt || "",
      rating: null,
      url,
      categories: [],
      tags: [],
      cast: [],
      directors: [],
      countries: [],
      year: null,
      contentType: /\/movies\//i.test(url) ? "movie" : "series"
    });
  }
  return items;
}
function scrapeSlideArticles(html2, base = "") {
  const slides = extractElements(html2, "*").filter((node) => /(?:^|\s)swiper-slide(?:\s|$)/i.test(node.attrs.class || "") && /<article\b/i.test(node.html));
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const slide of slides) {
    const article = extractElements(slide.html, "article")[0];
    const item = parseMediaItem(article?.html || slide.html, base);
    if (!item?.title || !item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    items.push(item);
  }
  return items;
}
function scrapeNamedMediaList(html2, headingPattern, base = "") {
  const root = parseHtml(html2);
  const headings = descendants(root).filter((node) => /^h[1-6]$/.test(node.tag));
  const match = headings.find((node) => {
    const text = cleanText(html2.slice(node.start, node.end)).toLowerCase();
    return headingPattern instanceof RegExp ? headingPattern.test(text) : text.includes(String(headingPattern).toLowerCase());
  });
  if (!match) return [];
  const sectionHeading = /^(?:latest\s+episodes?|latest\s+series|latest\s+movies|random\s+series|random\s+movies)$/i;
  const next = headings.find((node) => {
    if (node.start <= match.end) return false;
    return sectionHeading.test(cleanText(html2.slice(node.start, node.end)).toLowerCase());
  });
  const sectionHtml = html2.slice(match.end, next?.start ?? html2.length);
  const items = scrapeMediaList(sectionHtml, null, base);
  if (items.length) return items;
  let scope = match.parent;
  while (scope && scope !== root) {
    const found = scrapeMediaList(html2.slice(scope.start, scope.end), null, base);
    if (found.length) return found;
    scope = scope.parent;
  }
  return [];
}
function scrapePagination(html2, base = "") {
  const out = {
    currentPage: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
    nextPageUrl: null,
    prevPageUrl: null,
    pages: []
  };
  for (const link of extractLinks(html2)) {
    const label = link.title.trim();
    const className = link.className.toLowerCase();
    const pageNumber = Number(label) || Number(link.href.match(/\/page\/(\d+)/i)?.[1]) || Number(link.href.match(/[?&]paged?=(\d+)/i)?.[1]) || 0;
    if (pageNumber && (className.includes("page-link") || className.includes("page-numbers") || /\/page\/\d+\/?(?:[?#]|$)/i.test(link.href))) {
      const current = /current|active/i.test(className);
      if (!out.pages.some((page) => page.page === pageNumber)) {
        out.pages.push({ page: pageNumber, url: absolutizeUrl(link.href, base) || link.href, current });
      }
      if (current) out.currentPage = pageNumber;
    }
    if (/^(?:next|next »|»|older posts)$/i.test(label) || /(?:^|\s)next(?:\s|$)/i.test(className)) {
      out.hasNextPage = true;
      out.nextPageUrl = absolutizeUrl(link.href, base) || link.href;
    }
    if (/^(?:prev|previous|«|newer posts)$/i.test(label) || /(?:^|\s)(?:prev|previous)(?:\s|$)/i.test(className)) {
      out.hasPrevPage = true;
      out.prevPageUrl = absolutizeUrl(link.href, base) || link.href;
    }
  }
  if (out.pages.length) {
    out.pages.sort((a, b) => a.page - b.page);
    out.totalPages = Math.max(...out.pages.map((page) => page.page));
  }
  return out;
}
function extractScheduleObj(html2 = "") {
  const anchor = /\bscheduleObj\s*=(?!=)/.exec(html2);
  if (!anchor) return null;
  const start = html2.indexOf("{", anchor.index + anchor[0].length);
  if (start < 0) return null;
  let depth = 0, inString = false, quote = "", escaped = false;
  for (let i = start; i < html2.length; i += 1) {
    const char = html2[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) inString = false;
      continue;
    }
    if (char === '"' || char === "'") {
      inString = true;
      quote = char;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(html2.slice(start, i + 1).replace(/'/g, '"'));
          return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

// src/embed.js
var MEDIA_URL_RE = /\.(?:mp4|m3u8|mkv|webm|mov|m4v)(?:$|[?#])|\/(?:hls|stream|manifest|playlist)\/[^?#]*\.(?:ts|m4s|aac)(?:$|[?#])/i;
var STREAM_HINT_RE = /(?:manifest|hls|playlist|\.m3u8)/i;
var PLACEHOLDER_MEDIA_RE = /(?:example\.com|\.js(?:$|[?#])|\.css(?:$|[?#])|google-analytics|doubleclick)/i;
var DEAD_PAGE_RE = /video (?:is )?(?:unavailable|expired|removed|deleted)|no longer here|may have expired|(?:domain|site|video)[\s\S]{0,80}for sale|has been (?:deleted|removed)|content (?:deleted|unavailable)|file (?:was )?(?:deleted|removed)/i;
var IFRAME_SRC_ATTRS = ["src", "data-src", "data-lazy-src", "data-embed", "data-original", "data-url"];
var PLAYER_API_KEYS = [
  "streamingurl",
  "video_url",
  "videourl",
  "stream_url",
  "streamurl",
  "file",
  "url",
  "src",
  "source",
  "hls",
  "m3u8",
  "playlist",
  "videosource",
  "downloadlinks",
  "videosources"
];
function looksLikeMedia(url) {
  return MEDIA_URL_RE.test(String(url ?? ""));
}
function decodePlayerPhpData(url, base = "") {
  try {
    const parsed = new URL(url, base || void 0);
    if (!/\/player\.php$/i.test(parsed.pathname)) return [];
    let raw = parsed.searchParams.get("data") || "";
    if (!raw) return [];
    if (/%[0-9a-f]{2}/i.test(raw)) {
      try {
        raw = decodeURIComponent(raw);
      } catch {
      }
    }
    const json2 = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    const entries = Array.isArray(json2) ? json2 : Array.isArray(json2?.links) ? json2.links : Array.isArray(json2?.sources) ? json2.sources : [];
    return entries.map((entry) => {
      if (typeof entry === "string") {
        const link2 = absolutizeUrl(entry, parsed.origin);
        return link2 ? { language: "Default", link: link2 } : null;
      }
      const link = absolutizeUrl(entry?.link || entry?.url || entry?.src || "", parsed.origin);
      return link ? { language: cleanText(entry?.language || entry?.label || "") || "Default", link } : null;
    }).filter(Boolean);
  } catch {
    return [];
  }
}
function extractIframeUrls(html2, pageUrl = "") {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const match of String(html2 ?? "").matchAll(/<iframe\b[^>]*>/gi)) {
    const tag = match[0];
    if (IFRAME_DENY_RE.test(tag)) continue;
    for (const attr of IFRAME_SRC_ATTRS) {
      const attrMatch = tag.match(new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
      const raw = attrMatch?.[1] ?? attrMatch?.[2] ?? attrMatch?.[3];
      const absolute = absolutizeUrl(raw, pageUrl);
      if (!absolute || IFRAME_DENY_RE.test(absolute) || /^about:blank$/i.test(absolute)) continue;
      if (!seen.has(absolute)) {
        seen.add(absolute);
        out.push(absolute);
      }
      break;
    }
  }
  return out;
}
function extractMediaUrls(html2, pageUrl = "") {
  const source = String(html2 ?? "").replace(/\\+u0026/gi, "&").replace(/\\+\//g, "/");
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  const push = (raw) => {
    const absolute = absolutizeUrl(raw, pageUrl);
    if (!absolute || seen.has(absolute) || PLACEHOLDER_MEDIA_RE.test(absolute)) return;
    seen.add(absolute);
    found.push(absolute);
  };
  for (const match of source.matchAll(/["'](?:file|src|url|source|play_?url|video_?url)["']\s*:\s*["']([^"']+)["']/gi)) {
    if (MEDIA_URL_RE.test(match[1]) || STREAM_HINT_RE.test(match[1])) push(match[1]);
  }
  for (const match of source.matchAll(/<(?:video|source|embed)\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)) {
    if (MEDIA_URL_RE.test(match[1]) || STREAM_HINT_RE.test(match[1])) push(match[1]);
  }
  for (const match of source.matchAll(/https?:\/\/[^\s"'<>\\]+/gi)) {
    if (MEDIA_URL_RE.test(match[0])) push(match[0]);
  }
  const mp4 = found.filter((url) => /\.mp4(?:$|[?#])/i.test(url));
  const m3u8 = found.filter((url) => /\.m3u8(?:$|[?#])/i.test(url));
  return [...mp4, ...m3u8, ...found.filter((url) => !mp4.includes(url) && !m3u8.includes(url))];
}
function packerToken(index, base) {
  let out = "", value = index;
  do {
    const rem = value % base;
    out = (rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36)) + out;
    value = Math.floor(value / base);
  } while (value > 0);
  return out;
}
function unescapeJsString(raw) {
  return String(raw).replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\s\S])/g, (match, escape) => {
    if (escape[0] === "x" || escape[0] === "u") {
      return String.fromCharCode(Number.parseInt(escape.slice(1), 16));
    }
    const simple = { n: "\n", r: "\r", t: "	", b: "\b", f: "\f", v: "\v", 0: "\0" };
    return simple[escape] ?? escape;
  });
}
var PACKED_SCRIPT_RE = /eval\(\s*function\s*\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)[\s\S]{0,2000}?\}\s*\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(['"])((?:\\.|(?!\5)[^\\])*)\5\s*\.\s*split\s*\(\s*['"]\|['"]\s*\)/g;
function unpackPackedScripts(html2) {
  const source = String(html2 ?? "");
  if (!source.includes("eval(")) return "";
  const decoded = [];
  for (const match of source.matchAll(PACKED_SCRIPT_RE)) {
    const payload = unescapeJsString(match[2]);
    const base = Number(match[3]) || 62;
    const count = Number(match[4]);
    const words = unescapeJsString(match[6]).split("|");
    if (!payload || !count || count > 2e4 || payload.length > 4e5) continue;
    const dictionary = /* @__PURE__ */ new Map();
    for (let i = 0; i < count; i += 1) dictionary.set(packerToken(i, base), words[i] ?? "");
    decoded.push(payload.replace(/\w+/g, (token) => dictionary.has(token) ? dictionary.get(token) : token));
  }
  return decoded.join("\n");
}
var PACKED_FILE_DENY_RE = /\.(?:js|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|map)(?:$|[?#])|google|doubleclick|googletagmanager|analytics|jwpcdn\.com\/(?:libraries|player)|schema\.org/i;
function extractPackedConfigMedia(text, pageUrl = "") {
  const source = String(text ?? "").replace(/\\+\//g, "/").replace(/\\+u0026/gi, "&");
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  for (const match of source.matchAll(/["']?\b(?:file|src|source|play_?url|video_?url|hls|m3u8)["']?\s*[:=]\s*["']([^"']{6,2000})["']/gi)) {
    const absolute = absolutizeUrl(match[1], pageUrl);
    if (!/^https?:/i.test(absolute) || seen.has(absolute) || PACKED_FILE_DENY_RE.test(absolute)) continue;
    seen.add(absolute);
    found.push(absolute);
  }
  return found;
}
function extractScriptRedirect(html2, pageUrl = "") {
  const source = String(html2 ?? "").replace(/\\+\//g, "/");
  const patterns = [
    /(?:window\.|document\.)?location\.(?:href\s*=\s*|replace\(\s*|assign\(\s*)["']([^"']{4,2000})["']/i,
    /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]*content\s*=\s*["'][^"']*url\s*=\s*([^"'>]+)["']/i
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (!match) continue;
    const absolute = absolutizeUrl(match[1], pageUrl);
    if (/^https?:/i.test(absolute) && absolute !== pageUrl) return absolute;
  }
  return null;
}
function mediaUrlsFromJson(payload, pageUrl = "") {
  const found = [];
  const walk = (value, depth) => {
    if (depth > 6 || value == null) return;
    if (typeof value === "string") {
      if (!/^https?:\/\/|^\/\//.test(value)) return;
      const absolute = absolutizeUrl(value, pageUrl);
      if (absolute && !found.includes(absolute) && !PLACEHOLDER_MEDIA_RE.test(absolute)) found.push(absolute);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => walk(item, depth + 1));
      return;
    }
    if (typeof value === "object") {
      for (const [key, nested] of Object.entries(value)) {
        if (PLAYER_API_KEYS.some((candidate) => candidate.toLowerCase() === key.toLowerCase()) || typeof nested === "object") walk(nested, depth + 1);
      }
    }
  };
  walk(payload, 0);
  return found;
}
async function probePlayerApi(html2, pageUrl, { timeoutMs = 6e3, headers = {} } = {}) {
  const source = String(html2 ?? "").replace(/\\+\//g, "/");
  if (!/file_?code/i.test(source) || !/method\s*:\s*["']post["']/i.test(source)) return null;
  const fetchCall = source.match(/fetch\(\s*["']([^"']{2,200})["']/i)?.[1];
  const apiConstant = source.match(/[A-Za-z_$][\w$]*\s*=\s*["'](\/(?:[\w-]+\/)*(?:stream|video|source|play|embed)[\w-]*)["']/i)?.[1];
  const endpoint = absolutizeUrl(fetchCall || apiConstant || "", pageUrl);
  if (!/^https?:/i.test(endpoint)) return null;
  let sameOrigin = false;
  try {
    sameOrigin = new URL(endpoint).host === new URL(pageUrl).host;
  } catch {
    return null;
  }
  if (!sameOrigin) return null;
  const filecode = new URL(pageUrl).pathname.split("/").filter(Boolean).pop() || "";
  if (!filecode) return null;
  try {
    const res = await fetchWithWalls(endpoint, {
      headers: { ...headers, "Content-Type": "application/json", Accept: "application/json" },
      timeoutMs,
      retries: 0,
      allowPrivate: /^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(pageUrl)
    });
    if (!res.ok) return null;
    const urls = mediaUrlsFromJson(res.json(), pageUrl);
    return urls[0] ? { url: urls[0], endpoint } : null;
  } catch {
    return null;
  }
}
async function probeRavokApi(html2, pageUrl, { referer = "", timeoutMs = 6e3, headers = {} } = {}) {
  const source = String(html2 ?? "");
  const idMatch = source.match(/\bVPlayer\s*\(\s*["']([a-zA-Z0-9_-]{8,})["']/);
  if (!idMatch) return null;
  if (!/\/player\/index\.php\?data=/i.test(source) && !/\/player\/assets\/scripts\.php/i.test(source) && !/ravok\.buzz/i.test(pageUrl)) return null;
  let endpoint, id;
  try {
    id = idMatch[1];
    endpoint = absolutizeUrl(`/player/index.php?data=${encodeURIComponent(id)}&do=getVideo`, pageUrl);
    if (new URL(endpoint).host !== new URL(pageUrl).host) return null;
  } catch {
    return null;
  }
  const form = new URLSearchParams({ hash: id, r: referer || pageUrl }).toString();
  try {
    const res = await fetchWithWalls(endpoint, {
      method: "POST",
      body: form,
      referer: pageUrl,
      headers: {
        ...headers,
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "X-Requested-With": "XMLHttpRequest"
      },
      timeoutMs,
      retries: 0,
      allowPrivate: /^https?:\/\/(?:localhost|127\.0\.0\.1)/i.test(pageUrl)
    });
    if (!res.ok) return null;
    let payload = res.json();
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        return null;
      }
    }
    const urls = mediaUrlsFromJson(payload, pageUrl);
    const media = urls.find((url) => looksLikeMedia(url) || STREAM_HINT_RE.test(url)) || urls[0];
    return media ? { url: media, endpoint } : null;
  } catch {
    return null;
  }
}
function playerUrlCandidates(url) {
  const candidates = [url];
  for (const rule of PLAYER_RULES) {
    if (!rule.match.test(url)) continue;
    try {
      for (const derived of rule.candidates(url)) {
        if (derived && !candidates.includes(derived)) candidates.push(derived);
      }
    } catch {
    }
  }
  return candidates;
}
async function walkCandidate(startUrl, {
  referer,
  cookieJar,
  cookie = "",
  ua = "",
  timeoutMs,
  fetchTimeoutMs,
  allowPrivate
}) {
  const startedAt = Date.now();
  const visited = /* @__PURE__ */ new Set();
  const collected = [];
  const texts = [];
  let current = startUrl;
  let previousUrl = null;
  let firstIframe = null;
  let blockedBy = null;
  let ok2 = false;
  let httpStatus = 0;
  let hops = 0;
  for (let hop = 0; hop < MAX_EMBED_HOPS; hop += 1) {
    if (!current || visited.has(current) || Date.now() - startedAt > timeoutMs) break;
    visited.add(current);
    hops += 1;
    const hopReferer = hop === 0 ? referer : previousUrl;
    const res = await fetchWithWalls(current, {
      referer: hopReferer,
      cookie,
      ua,
      cookieJar,
      timeoutMs: Math.min(fetchTimeoutMs, Math.max(1500, timeoutMs - (Date.now() - startedAt))),
      retries: 0,
      maxRedirects: 3,
      allowPrivate
    });
    httpStatus = res.status;
    if (res.blocked && !blockedBy) blockedBy = res.blocked;
    if (!res.ok) break;
    ok2 = true;
    const html2 = res.text();
    texts.push(html2.slice(0, 8192));
    if (looksLikeMedia(current) && !collected.includes(current)) collected.push(current);
    const unpacked = unpackPackedScripts(html2);
    for (const url of extractMediaUrls(unpacked ? `${html2}
${unpacked}` : html2, current)) {
      if (!collected.includes(url)) collected.push(url);
    }
    if (unpacked) {
      for (const url of extractPackedConfigMedia(unpacked, current)) {
        if (!collected.includes(url)) collected.push(url);
      }
    }
    const iframeSrc = extractIframeUrls(html2, current)[0] || decodePlayerPhpData(current)[0]?.link || null;
    if (!collected.length && !iframeSrc) {
      const api = await probePlayerApi(html2, current, {
        timeoutMs: Math.max(1500, fetchTimeoutMs - 1e3),
        headers: buildRequestHeaders({ url: current, referer: hopReferer, dest: "document" })
      });
      if (api?.url) collected.push(api.url);
      else {
        const ravok = await probeRavokApi(unpacked ? `${html2}
${unpacked}` : html2, current, {
          referer: hopReferer || current,
          timeoutMs: Math.max(1500, fetchTimeoutMs - 1e3),
          headers: buildRequestHeaders({ url: current, referer: hopReferer, dest: "document" })
        });
        if (ravok?.url) collected.push(ravok.url);
      }
    }
    const scriptRedirect = !collected.length ? extractScriptRedirect(html2, current) : null;
    if (!iframeSrc && scriptRedirect) {
      previousUrl = current;
      current = scriptRedirect;
      continue;
    }
    if (!iframeSrc) break;
    if (!firstIframe) firstIframe = iframeSrc;
    if (!looksLikeMedia(iframeSrc)) {
      previousUrl = current;
      current = iframeSrc;
      continue;
    }
    if (!collected.includes(iframeSrc)) collected.push(iframeSrc);
    break;
  }
  return {
    ok: ok2,
    httpStatus,
    blockedBy,
    hops,
    collected,
    firstIframe,
    dead: texts.some((text) => DEAD_PAGE_RE.test(text)),
    textSample: cleanText(texts.join(" ")).slice(0, 400)
  };
}
async function resolveEmbed(pageUrl, {
  referer = null,
  cookie = "",
  ua = "",
  timeoutMs = EMBED_TIMEOUT_MS,
  fetchTimeoutMs = Math.min(8e3, TIMEOUT_MS),
  allowPrivate = false,
  browser = BROWSER_FALLBACK
} = {}) {
  const startedAt = Date.now();
  const cookieJar = new CookieJar();
  if (cookie) cookieJar.absorb(String(cookie).split(/;\s*/), pageUrl);
  let browserInfo = null;
  const candidates = playerUrlCandidates(pageUrl);
  const tried = [];
  let best = null;
  let browserMedia = null;
  for (const candidate of candidates) {
    if (Date.now() - startedAt > timeoutMs) break;
    const remaining = Math.max(1500, timeoutMs - (Date.now() - startedAt));
    const walk = await walkCandidate(candidate, {
      referer,
      cookieJar,
      cookie,
      ua,
      timeoutMs: remaining,
      fetchTimeoutMs: Math.min(fetchTimeoutMs, remaining),
      allowPrivate
    });
    tried.push({ url: candidate, status: walk.collected.length ? "resolved" : walk.blockedBy ? "blocked" : walk.ok ? "no-media" : "unreachable", httpStatus: walk.httpStatus });
    if (!best || walk.collected.length > best.collected.length || !best.collected.length && walk.ok) best = walk;
    if (walk.collected.length) break;
  }
  let mediaUrls = best?.collected ?? [];
  if (!mediaUrls.length && browser && Date.now() - startedAt < timeoutMs) {
    browserInfo = await solveWithBrowser(pageUrl, {
      referer: referer || pageUrl,
      timeoutMs: Math.max(2e3, timeoutMs - (Date.now() - startedAt))
    });
    browserMedia = browserInfo?.media || null;
    const browserHtmlMedia = browserInfo?.html ? extractMediaUrls(browserInfo.html, pageUrl).filter(looksLikeMedia) : [];
    if (browserInfo?.cookies) {
      cookieJar.absorb(browserInfo.cookies.split(/;\s*/), pageUrl);
      const retryCookie = browserInfo.cookies;
      const retryUa = browserInfo.userAgent || ua;
      for (const candidate of candidates) {
        if (Date.now() - startedAt > timeoutMs) break;
        const remaining = Math.max(1500, timeoutMs - (Date.now() - startedAt));
        const walk = await walkCandidate(candidate, {
          referer,
          cookieJar,
          cookie: retryCookie,
          ua: retryUa,
          timeoutMs: remaining,
          fetchTimeoutMs: Math.min(fetchTimeoutMs, remaining),
          allowPrivate
        });
        if (walk.collected.length) {
          best = walk;
          break;
        }
        if (!best?.blockedBy && walk.blockedBy) best = walk;
      }
    }
    mediaUrls = best?.collected ?? [];
    if (!mediaUrls.length && browserMedia) mediaUrls.push(browserMedia);
    for (const url of browserHtmlMedia) {
      if (!mediaUrls.includes(url)) mediaUrls.push(url);
    }
  }
  const status = mediaUrls.length ? "resolved" : best?.blockedBy ? "blocked" : best?.dead ? "dead" : best?.ok ? "no-media" : "unreachable";
  const mediaReferer = best?.firstIframe && !looksLikeMedia(best.firstIframe) ? best.firstIframe : pageUrl || referer;
  return {
    ok: best?.ok ?? false,
    status,
    blockedBy: best?.blockedBy ?? null,
    videoUrl: mediaUrls[0] ?? null,
    mediaUrls,
    referer: mediaReferer,
    cookie: cookieJar.header(mediaUrls[0] || pageUrl) || "",
    iframeSrc: best?.firstIframe ?? null,
    redirectTarget: mediaUrls[0] ?? best?.firstIframe ?? pageUrl,
    via: browserInfo && mediaUrls.length ? `browser:${browserInfo.engine}` : candidates.length > 1 && mediaUrls.length ? "rule" : "static",
    browser: browserInfo ? { engine: browserInfo.engine, userAgent: browserInfo.userAgent } : null,
    userAgent: browserInfo?.userAgent || "",
    candidatesTried: tried,
    hops: best?.hops ?? 0,
    httpStatus: best?.httpStatus ?? 0,
    error: best?.ok ? null : best?.textSample || null
  };
}

// src/stream.js
var MEDIA_EXT_RE = /\.(?:m3u8|mp4|m4v|webm|mkv|mov|ts|m4s|aac|mp3|vtt|srt)(?:$|[?#])/i;
var MEDIA_HINT_RE = /\/(?:hls|hls2|stream|segments?|media|video|manifest|playlist)\/|\b(?:manifest|playlist|mimeType=video)\b|\.m3u8/i;
function isMediaUrl(url = "") {
  return MEDIA_EXT_RE.test(url) || MEDIA_HINT_RE.test(url);
}
function proxyMediaUrl(url, base, referer, cookie) {
  let out = `${base}/stream?url=${encodeURIComponent(url)}`;
  if (referer) out += `&referer=${encodeURIComponent(referer)}`;
  if (cookie) out += `&cookie=${encodeURIComponent(cookie)}`;
  return out;
}
function rewriteM3u8(playlist, mediaUrl, base, referer = "", cookie = "") {
  const lines = String(playlist).split(/\r?\n/);
  const rewriteUri = (raw) => {
    const absolute = absolutizeUrl(raw, mediaUrl);
    if (!absolute || !/^https?:/i.test(absolute)) return raw;
    return proxyMediaUrl(absolute, base, referer || absolute, cookie);
  };
  return lines.map((line) => {
    if (line.startsWith("#")) {
      if (!/URI\s*=/i.test(line)) return line;
      return line.replace(/URI\s*=\s*"([^"]+)"/gi, (match, uri) => `URI="${rewriteUri(uri)}"`);
    }
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("data:")) return line;
    return rewriteUri(trimmed);
  }).join("\n");
}
var RELAY_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "etag",
  "last-modified"
];
async function proxyStream(rawUrl, {
  base = "",
  referer = "",
  cookie = "",
  range = "",
  inboundCookie = "",
  allowPrivate = false,
  timeoutMs = STREAM_TIMEOUT_MS,
  ua = ""
} = {}) {
  let target;
  try {
    target = await assertPublicUrl(rawUrl, { allowPrivate });
  } catch (err) {
    return { ok: false, status: 400, headers: {}, body: { success: false, error: err.message, status: "invalid-url" } };
  }
  if (!isMediaUrl(target.toString())) {
    return { ok: false, status: 400, headers: {}, body: { success: false, error: "Target does not look like a media resource", status: "invalid-media" } };
  }
  const extra = {};
  if (range) extra.Range = range;
  const cookieValue = [cookie, inboundCookie].filter(Boolean).join("; ") || void 0;
  let res = await fetchWithWalls(target.toString(), {
    referer: referer || void 0,
    origin: referer ? new URL(referer).origin : void 0,
    cookie: cookieValue,
    dest: "video",
    mode: range ? "cors" : "no-cors",
    headers: extra,
    timeoutMs,
    retries: 1,
    allowPrivate,
    ua
  });
  if (res.blocked) {
    const retry = await fetchWithWalls(target.toString(), {
      referer: `${target.origin}/`,
      origin: target.origin,
      dest: "video",
      extra,
      timeoutMs,
      retries: 0,
      allowPrivate,
      ua
    });
    if (!retry.blocked && retry.ok) res = retry;
  }
  if (res.blocked || !res.ok && res.status >= 400) {
    return {
      ok: false,
      status: res.blocked ? 403 : res.status || 502,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: {
        success: false,
        status: "blocked",
        blockedBy: res.blocked,
        upstreamStatus: res.status,
        error: res.blocked ? `Upstream anti-bot check refused the request (${res.blocked}, HTTP ${res.status}). Pass the real player page as referer or a clearance cookie.` : `Upstream returned HTTP ${res.status}`
      }
    };
  }
  const headers = { "Access-Control-Allow-Origin": "*" };
  for (const name of RELAY_HEADERS) {
    const value = res.headers?.get(name);
    if (value) headers[name] = value;
  }
  headers["Access-Control-Expose-Headers"] = "Content-Length, Content-Range, Accept-Ranges";
  headers["Cache-Control"] = /\.m3u8(?:$|[?#])/i.test(target.toString()) ? "public, max-age=60" : "public, max-age=3600";
  const contentType = res.headers?.get("content-type") || "";
  const isPlaylist = /\.m3u8(?:$|[?#])/i.test(target.toString()) || /mpegurl/i.test(contentType) || res.buffer().subarray(0, 16).toString("utf8").trim().startsWith("#EXTM3U");
  if (isPlaylist) {
    headers["Content-Type"] = "application/vnd.apple.mpegurl; charset=utf-8";
    delete headers["Content-Length"];
    return {
      ok: true,
      status: res.status,
      headers,
      body: rewriteM3u8(res.text(), target.toString(), base, referer || `${target.origin}/`, cookie)
    };
  }
  return { ok: true, status: res.status, headers, body: res.buffer() };
}
async function probeMediaUrl(rawUrl, {
  referer = "",
  cookie = "",
  timeoutMs = 6e3,
  allowPrivate = false,
  ua = ""
} = {}) {
  let target;
  try {
    target = await assertPublicUrl(rawUrl, { allowPrivate });
  } catch (err) {
    return { ok: false, status: 400, blockedBy: null, reason: err.message };
  }
  const attempt = (ref, cook) => fetchWithWalls(target.toString(), {
    referer: ref || void 0,
    origin: ref ? new URL(ref).origin : void 0,
    cookie: cook || void 0,
    dest: "video",
    mode: "cors",
    headers: { Range: "bytes=0-1023" },
    timeoutMs,
    retries: 0,
    allowPrivate,
    ua
  });
  let res = await attempt(referer || `${target.origin}/`, cookie);
  if (res.blocked || !res.ok && res.status >= 400) {
    const retry = await attempt(`${target.origin}/`, "");
    if (!retry.blocked && retry.ok) res = retry;
  }
  if (res.blocked) return { ok: false, status: 403, blockedBy: res.blocked, reason: "anti-bot wall" };
  if (!res.ok || ![200, 206, 304].includes(res.status)) {
    return { ok: false, status: res.status || 502, blockedBy: null, reason: `HTTP ${res.status || 0}` };
  }
  const contentType = String(res.headers?.get("content-type") || "").toLowerCase();
  const head = res.buffer().subarray(0, 128).toString("utf8").trim();
  if (contentType.includes("text/html") || /^<(?:!doctype|html)/i.test(head) || /cf-chl-|just a moment|challenge-platform/i.test(head)) {
    return { ok: false, status: 403, blockedBy: "challenge", reason: "HTML challenge page" };
  }
  if (/\.m3u8(?:$|[?#])/i.test(target.toString()) && !head.startsWith("#EXTM3U")) {
    return { ok: false, status: 502, blockedBy: null, reason: "invalid HLS playlist" };
  }
  return { ok: true, status: res.status, blockedBy: null, contentType, url: target.toString() };
}

// src/cache.js
var TtlCache = class {
  constructor({ ttlMs = 3e5, maxEntries = 500 } = {}) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.store = /* @__PURE__ */ new Map();
  }
  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }
  set(key, value, ttlMs = this.ttlMs) {
    if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest !== void 0) this.store.delete(oldest);
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }
  delete(key) {
    return this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
};

// src/parsers.js
var LANGUAGES = [
  ["English", /\b(?:english|eng)\b/i],
  ["Hindi", /\bhindi\b/i],
  ["Japanese", /\b(?:japanese|japaneses|jap)\b/i],
  ["Tamil", /\btamil\b/i],
  ["Telugu", /\btelugu\b/i],
  ["Malayalam", /\b(?:malayalam|malyalam)\b/i],
  ["Spanish", /\bspanish\b/i],
  ["French", /\bfrench\b/i],
  ["German", /\bgerman\b/i],
  ["Korean", /\bkorean\b/i],
  ["Portuguese", /\bportuguese\b/i],
  ["Chinese", /\bchinese\b/i],
  ["Kannada", /\bkannada\b/i],
  ["Bengali", /\bbengali\b/i]
];
function detectedLanguages(text = "") {
  return LANGUAGES.filter(([, re]) => re.test(String(text))).map(([name]) => name);
}
function extractRating(text = "") {
  return String(text).match(/(?:TMDB|IMDb)\s*([\d.]+)/i)?.[1] ?? String(text).match(/\b([\d.]+)\s*(?:TMDB|IMDb)\b/i)?.[1] ?? null;
}
function firstImage(html2, base = "") {
  const image = extractElements(html2, "img").find((node) => {
    const src = node.attrs["data-lazy-src"] || node.attrs["data-src"] || node.attrs["data-original"] || node.attrs.src;
    return src && !/^data:image\//i.test(src);
  });
  if (!image) return { src: null, alt: "" };
  const raw = image.attrs["data-lazy-src"] || image.attrs["data-src"] || image.attrs["data-original"] || image.attrs.src;
  return { src: normalizeImage(absolutizeUrl(raw, base)), alt: image.attrs.alt || image.attrs.title || "" };
}
function titleFromHtml(html2, slug = "", pageText = "") {
  const heading = extractElements(html2, ["h1", "h2"]).find((node) => /(?:^|\s)entry-title(?:\s|$)/i.test(node.attrs.class || "") || node.tag === "h1");
  const documentTitle = cleanText(extractElements(html2, "title")[0]?.text || "");
  const suffix = Object.values(SITES).map((site) => site.titleSuffix.source).join("|");
  const strippedDocTitle = documentTitle.replace(new RegExp(`(?:${suffix})$`, "i"), "").trim();
  const episodeCaption = (pageText || cleanText(html2)).match(/Season\s*\d+\s*Episode\s*\d+\s*[-–—]\s*([^|]{2,120})/i)?.[1]?.trim();
  const headingText = cleanText(heading?.text || "");
  const title = (episodeCaption && strippedDocTitle && strippedDocTitle !== headingText ? strippedDocTitle : headingText || strippedDocTitle).trim();
  return title || cleanText(slug.replace(/-\d{1,2}x\d{1,3}$/i, "").replace(/-/g, " "));
}
function iframeSourceAttrs(element) {
  for (const attr of ["src", "data-src", "data-lazy-src", "data-embed", "data-original", "data-url"]) {
    if (!element.attrs[attr]) continue;
    const absolute = absolutizeUrl(element.attrs[attr]);
    if (absolute && !IFRAME_DENY_RE.test(absolute) && !/^about:blank$/i.test(absolute)) return absolute;
  }
  return "";
}
function scrapeSectionRails(html2, base = "") {
  const headings = extractElements(html2, ["h1", "h2", "h3", "h4"]).filter((node) => /(?:^|\s)section-title(?:\s|$)/i.test(node.attrs.class || "") || /^(?:most-watched|fresh drops|latest episodes?|latest series|latest movies)/i.test(cleanText(node.text)));
  const rails = [];
  for (const [index, heading] of headings.entries()) {
    const next = headings[index + 1];
    const sectionHtml = html2.slice(heading.end, next?.start ?? Math.min(html2.length, heading.end + 6e4));
    const items = [
      ...scrapeChartItems(sectionHtml, base),
      ...scrapeSlideArticles(sectionHtml, base)
    ];
    if (items.length) rails.push({ heading: cleanText(heading.text), items });
  }
  return rails;
}
function dedupeItems(items) {
  const seen = /* @__PURE__ */ new Set();
  return items.filter((item) => {
    if (!item?.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}
function parseHome(html2, base = "") {
  const result = {
    baseUrl: base,
    latestEpisodes: scrapeNamedMediaList(html2, /^latest\s+episodes?$/i, base),
    latestSeries: scrapeNamedMediaList(html2, /^latest\s+series$/i, base),
    latestMovies: scrapeNamedMediaList(html2, /^latest\s+movies$/i, base),
    randomSeries: scrapeNamedMediaList(html2, /^random\s+series$/i, base),
    randomMovies: scrapeNamedMediaList(html2, /^random\s+movies$/i, base),
    schedule: extractScheduleObj(html2),
    navigation: extractLinks(extractElements(html2, "nav")[0]?.html || "").map((link) => ({
      title: link.title,
      url: absolutizeUrl(link.href, base) || link.href
    })).filter((item) => item.title),
    media: scrapeMediaList(html2, null, base)
  };
  if (!result.latestEpisodes.length || !result.latestSeries.length || !result.latestMovies.length) {
    const rails = scrapeSectionRails(html2, base);
    const find = (pattern) => rails.find((rail) => pattern.test(rail.heading))?.items || [];
    if (!result.latestEpisodes.length) result.latestEpisodes = find(/fresh drops|latest episodes?/i);
    if (!result.latestSeries.length) result.latestSeries = find(/most-watched series|popular series/i);
    if (!result.latestMovies.length) result.latestMovies = find(/most-watched films|most-watched movies|popular movies|latest movies/i);
    result.trendingSeries = find(/most-watched series|popular series/i);
    result.trendingMovies = find(/most-watched films|most-watched movies|popular movies/i);
  }
  result.media = dedupeItems([
    ...result.latestEpisodes,
    ...result.latestSeries,
    ...result.latestMovies,
    ...result.randomSeries,
    ...result.randomMovies,
    ...result.media
  ]);
  return result;
}
function parseSearch(html2, base = "") {
  const scoped = extractElements(html2, "*").some((node) => node.attrs.id === "aa-movies") ? scrapeMediaList(html2, "aa-movies", base) : [];
  return {
    results: scoped.length ? scoped : scrapeMediaList(html2, null, base),
    pagination: scrapePagination(html2, base)
  };
}
function parseEpisodes(html2, base = "") {
  const candidates = extractElements(html2, "li").filter((item) => /\/episode\//i.test(item.html) && /<img\b/i.test(item.html));
  const unique = /* @__PURE__ */ new Map();
  for (const item of candidates) {
    const link = extractLinks(item.html, base).find((candidate) => /\/episode\//i.test(candidate.href));
    if (!link) continue;
    const prior = unique.get(link.href);
    if (!prior || item.html.length < prior.html.length) unique.set(link.href, { item, link });
  }
  return [...unique.values()].sort((a, b) => a.item.start - b.item.start).map(({ item, link }) => {
    const text = cleanText(item.text);
    const numberMatch = text.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i) || link.href.match(/\b(\d{1,2})x(\d{1,3})(?:\/|$)/i);
    const heading = extractElements(item.html, ["h1", "h2", "h3", "h4", "h5", "h6"])[0];
    const timeNode = extractElements(item.html, ["time", "span"]).find((node) => node.tag === "time" || /(?:^|\s)time(?:\s|$)/i.test(node.attrs.class || ""));
    return {
      seasonNumber: numberMatch ? Number(numberMatch[1]) : null,
      episodeNumber: numberMatch ? `${numberMatch[1]}x${numberMatch[2]}` : null,
      title: cleanText(heading?.text || "") || (numberMatch ? `Episode ${numberMatch[2]}` : cleanText(link.title)),
      image: firstImage(item.html, base).src,
      time: timeNode?.text || "",
      url: link.href
    };
  });
}
function parseSeasons(html2) {
  const seasons = /* @__PURE__ */ new Map();
  for (const element of extractElements(html2, ["a", "button", "option", "li", "span"])) {
    const attrs = element.attrs || {};
    const marks = `${attrs.class || ""} ${attrs.id || ""}`;
    const label = cleanText(element.text);
    const explicit = attrs["data-season"] || attrs["data-season-number"];
    const labelMatch = label.match(/^season\s*(\d+)\b/i) || element.tag !== "li" && label.match(/\bseason\s*(\d+)\b/i);
    const number = Number(explicit || labelMatch?.[1]);
    if (!Number.isInteger(number) || number < 1) continue;
    if (element.tag === "li" && !explicit && !/season|sel-temp/i.test(marks) && !/^season\s*\d+$/i.test(label)) continue;
    if (!explicit && element.tag !== "li" && !labelMatch) continue;
    if (!seasons.has(number)) {
      seasons.set(number, {
        name: `Season ${number}`,
        seasonNumber: number,
        dataPost: attrs["data-post"] || "",
        ajaxUrl: attrs["data-post"] ? `/series/${attrs["data-post"]}/season/${number}` : null
      });
    }
  }
  return [...seasons.values()].sort((a, b) => a.seasonNumber - b.seasonNumber);
}
function parseSeries(html2, base = "", slug = "") {
  const classes = extractElements(html2, ["article", "body", "div"]).map((node) => node.attrs.class || "").join(" ");
  const meta = extractMetadata(classes);
  const poster = firstImage(
    extractElements(html2, "*").find((node) => /(?:^|\s)(?:post-thumbnail|poster)(?:\s|$)/i.test(node.attrs.class || ""))?.html || html2,
    base
  );
  const backdropNode = extractElements(html2, "img").find((node) => /TPostBg|bghd|backdrop/i.test(`${node.attrs.class || ""} ${node.parent?.attrs?.class || ""}`));
  const backdrop = backdropNode ? normalizeImage(absolutizeUrl(backdropNode.attrs["data-src"] || backdropNode.attrs.src, base)) : null;
  const descriptionNode = extractElements(html2, ["div", "p"]).find((node) => /(?:^|\s)(?:description|entry-content|summary)(?:\s|$)/i.test(node.attrs.class || ""));
  const text = cleanText(html2);
  const rating = extractRating(text);
  const infos = text.match(/(?:\d{4})\s+(?:ON AIR|ENDED|UPCOMING)/i)?.[0] || "";
  const seasonCount = text.match(/(\d+)\s+Seasons?\s*-\s*(\d+)\s+Episodes?/i);
  const episodes = parseEpisodes(html2, base);
  return {
    slug,
    url: slug ? `${base}/series/${slug}/` : null,
    title: titleFromHtml(html2, slug),
    poster: poster.src,
    backdrop,
    description: cleanText(descriptionNode?.innerHtml || ""),
    rating,
    year: infos.match(/\b(\d{4})\b/)?.[1] || meta.year || null,
    status: infos.match(/\b(ON AIR|ENDED|UPCOMING|RETURNING)\b/i)?.[1] || null,
    duration: text.match(/\b(\d+)\s*min\b/i)?.[1] || "",
    seasonsCount: seasonCount ? Number(seasonCount[1]) : null,
    episodesCount: seasonCount ? Number(seasonCount[2]) : episodes.length,
    categories: extractTermLinks(html2, "categories"),
    tags: extractTermLinks(html2, "tags"),
    cast: extractTermLinks(html2, "cast"),
    directors: extractTermLinks(html2, "directors"),
    seasons: parseSeasons(html2),
    episodes,
    pagination: scrapePagination(html2, base),
    languages: detectedLanguages(text),
    contentType: meta.contentType || "series"
  };
}
function parseModalDownloads(html2, base = "") {
  const rows = extractElements(html2, ["div", "li", "tr"]).filter((node) => /(?:^|\s)(?:link-row|download-row)(?:\s|$)/i.test(node.attrs.class || "") && /<a\b/i.test(node.html));
  return rows.map((row) => {
    const link = extractLinks(row.html, base).find((item) => /^download$/i.test(item.title) || item.href);
    if (!link?.href) return null;
    const tags = extractElements(row.html, ["span", "i", "em"]).filter((node) => /(?:^|\s)tag1?(?:\s|$)/i.test(node.attrs.class || "")).map((node) => cleanText(node.text)).filter(Boolean);
    const nameNode = extractElements(row.html, ["span", "div"]).find((node) => /(?:^|\s)server-name(?:\s|$)/i.test(node.attrs.class || ""));
    return {
      name: cleanText(nameNode?.text || "") || cleanText(row.text).replace(/\bdownload\b/gi, "").trim().split(/\s+/)[0] || "Mirror",
      url: absolutizeUrl(link.href, base),
      languages: tags.flatMap(detectedLanguages),
      quality: tags.find((tag) => /\b(?:2160p|1080p|720p|480p|360p|4k|hd|fhd|sd)\b/i.test(tag)) || "",
      type: "download"
    };
  }).filter(Boolean);
}
function parseDownloadAnchors(html2, base = "") {
  const anchors = extractElements(html2, "a", { includeAncestors: true }).filter((node) => /^download$/i.test(cleanText(node.text)) && node.attrs.href);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const anchor of anchors) {
    const absolute = absolutizeUrl(anchor.attrs.href, base);
    if (!absolute || seen.has(absolute)) continue;
    seen.add(absolute);
    const container = anchor.ancestors.find(
      (ancestor) => ["li", "div", "tr", "article"].includes(ancestor.tag) && (ancestor.text.match(/\bdownload\b/gi) || []).length === 1 && ancestor.text.length < 500 && ancestor.text.length > anchor.text.length
    );
    const label = cleanText(container?.text || "").replace(/\bdownload\b/gi, " ").trim();
    const words = label.match(/[A-Za-z][A-Za-z0-9._'+-]*/g) || [];
    const ignore = /^(?:server|sever|download|multi|audio|sub|dub|hindi|english|eng|japanese|jap|tamil|telugu|malayalam|2160p|1080p|720p|480p|360p|4k|uhd|fhd|hd|sd)$/i;
    const name = words.find((word) => !ignore.test(word) && !/^\d+$/.test(word)) || "Mirror";
    out.push({
      name,
      url: absolute,
      languages: detectedLanguages(label),
      quality: label.match(/\b(2160p|1080p|720p|480p|360p|4k|8k|uhd|fhd|hd|sd)\b/i)?.[1] || "",
      type: "download"
    });
  }
  return out;
}
function parsePlayerServers(html2, base = "") {
  const iframes = extractElements(html2, "iframe", { includeAncestors: true });
  const iframeByPane = /* @__PURE__ */ new Map();
  const orderedIframes = [];
  for (const iframe of iframes) {
    const src = iframeSourceAttrs(iframe);
    if (!src) continue;
    const pane = iframe.ancestors.find((ancestor) => /(?:^|[#\s_-])options?-(\d+)/i.test(ancestor.attrs.id || ""));
    const key = pane?.attrs.id?.match(/options?-(\d+)/i)?.[1] || null;
    const entry = {
      src,
      paneId: pane?.attrs.id || null,
      name: cleanText(iframe.attrs.title || iframe.attrs["data-server"] || iframe.attrs["data-name"] || ""),
      isActive: /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(`${iframe.attrs.class || ""} ${pane?.attrs.class || ""}`)
    };
    orderedIframes.push(entry);
    if (key) iframeByPane.set(key, entry);
  }
  const servers = [];
  const seen = /* @__PURE__ */ new Set();
  const serverButtons = extractElements(html2, ["div", "button", "a"]).filter((node) => /(?:^|\s)server-btn(?:\s|$)/i.test(node.attrs.class || "") && /changeServer\s*\(\s*(\d+)\s*\)/i.test(node.attrs.onclick || ""));
  if (serverButtons.length) {
    for (const button of serverButtons) {
      const index = Number(button.attrs.onclick.match(/changeServer\s*\(\s*(\d+)\s*\)/i)[1]);
      const iframe = iframeByPane.get(String(index)) || orderedIframes.find((entry) => entry.paneId === `#options-${index}`);
      if (!iframe) continue;
      const info = cleanText(extractElements(button.html, ["div", "span"]).find((node) => /(?:^|\s)server-info(?:\s|$)/i.test(node.attrs.class || ""))?.text || "");
      const label = cleanText(extractElements(button.html, ["div", "span"]).find((node) => /(?:^|\s)server-name(?:\s|$)/i.test(node.attrs.class || ""))?.text || "");
      const buttonName = info || label.replace(/server\s*\d+/i, "").trim() || `Server ${index + 1}`;
      seen.add(iframe.src);
      servers.push({
        name: buttonName,
        language: "Default",
        languages: [],
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: /(?:^|\s)active(?:\s|$)/i.test(button.attrs.class || ""),
        originalUrl: iframe.src,
        referer: iframe.src,
        serverGroup: buttonName,
        type: "embed"
      });
    }
  }
  const languageBlocks = extractElements(html2, ["div", "section", "ul"]).filter((node) => /(?:^|\s)(?:lrt|language-block|lang-opt)(?:\s|$)/i.test(node.attrs.class || "") && /\/episode\/|options?-\d+|<iframe\b/i.test(node.html));
  const languageBlocksWithIframes = languageBlocks.filter((block) => /<iframe\b/i.test(block.html));
  const activeBlocks = languageBlocksWithIframes.length ? languageBlocksWithIframes : languageBlocks;
  for (const block of activeBlocks) {
    const blockId = block.attrs.id || "";
    const language = cleanText(
      extractElements(html2, ["a", "span", "button", "div", "li"]).find((node) => node.attrs.tab === blockId)?.text || ""
    ) || "Default";
    const tabAnchors = extractElements(block.html, "a").filter((anchor) => /#options?-\d+/i.test(anchor.attrs.href || ""));
    for (const anchor of tabAnchors) {
      const key = anchor.attrs.href.match(/options?-(\d+)/i)?.[1];
      const iframe = iframeByPane.get(key);
      if (!iframe || seen.has(iframe.src)) continue;
      seen.add(iframe.src);
      const label = cleanText(anchor.text);
      servers.push({
        name: cleanText(extractElements(anchor.html, ["span", "b", "strong", "div"]).find((node) => /(?:^|\s)(?:server|sever)(?:\s|$)/i.test(node.attrs.class || ""))?.text || "") || label.replace(/(?:server|sever)\s*\d+/i, "").trim() || iframe.name || hostLabel(iframe.src),
        language,
        languages: detectedLanguages(`${language} ${label}`),
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(anchor.attrs.class || "") || iframe.isActive,
        originalUrl: iframe.src,
        type: "embed"
      });
    }
  }
  if (!servers.length) {
    const tabList = extractElements(html2, "ul").find((node) => /(?:^|\s)aa-tbs-video(?:\s|$)/i.test(node.attrs.class || ""));
    const anchors = extractElements(tabList?.html || "", "a").filter((anchor) => /#options?-\d+/i.test(anchor.attrs.href || ""));
    for (const anchor of anchors) {
      const key = anchor.attrs.href.match(/options?-(\d+)/i)?.[1];
      const iframe = iframeByPane.get(key);
      if (!iframe || seen.has(iframe.src)) continue;
      seen.add(iframe.src);
      const label = cleanText(anchor.text);
      servers.push({
        name: label.replace(/(?:server|sever)\s*\d+/i, "").trim() || iframe.name || hostLabel(iframe.src),
        language: "Default",
        languages: detectedLanguages(label),
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(anchor.attrs.class || ""),
        originalUrl: iframe.src,
        type: "embed"
      });
    }
  }
  if (!servers.length) {
    const switchers = extractElements(html2, ["a", "span", "button"]).filter((node) => node.attrs.tab && /^ln\d+$/i.test(node.attrs.tab));
    for (const [index, iframe] of orderedIframes.entries()) {
      if (seen.has(iframe.src)) continue;
      seen.add(iframe.src);
      const tab = switchers[index];
      const label = cleanText(tab?.text || "") || iframe.name || hostLabel(iframe.src);
      servers.push({
        name: label.replace(/(?:server|sever)\s*\d+/i, "").trim() || hostLabel(iframe.src),
        language: "Default",
        languages: detectedLanguages(label),
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: tab ? /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(tab.attrs.class || "") : index === 0,
        originalUrl: iframe.src,
        type: "embed"
      });
    }
  }
  if (servers.length) {
    const spare = orderedIframes.map((entry) => entry.src).filter((src) => !seen.has(src));
    let cursor = 0;
    for (const server of servers) {
      if (spare[cursor]) {
        server.originalUrl = spare[cursor++];
        seen.add(server.originalUrl);
      }
    }
  }
  const expandedServers = [];
  const finalSeen = /* @__PURE__ */ new Set();
  for (const server of servers) {
    const languages = decodePlayerPhpData(server.originalUrl, base);
    if (!languages.length) {
      if (finalSeen.has(server.originalUrl)) continue;
      finalSeen.add(server.originalUrl);
      expandedServers.push(server);
      continue;
    }
    for (const entry of languages) {
      if (finalSeen.has(entry.link)) continue;
      finalSeen.add(entry.link);
      expandedServers.push({
        ...server,
        language: entry.language,
        languages: detectedLanguages(entry.language),
        originalUrl: entry.link,
        referer: server.referer || server.originalUrl
      });
    }
  }
  expandedServers.forEach((server, index) => {
    server.number = index + 1;
  });
  return expandedServers;
}
function hostLabel(url) {
  try {
    const parts = new URL(url).hostname.replace(/^www\./, "").split(".");
    const label = parts.length > 1 ? parts[parts.length - 2] : parts[0];
    return label ? label.charAt(0).toUpperCase() + label.slice(1) : "Player";
  } catch {
    return "Player";
  }
}
function parseEpisode(html2, base = "", slug = "") {
  const poster = firstImage(
    extractElements(html2, "*").find((node) => /(?:^|\s)post-thumbnail(?:\s|$)/i.test(node.attrs.class || ""))?.html || html2,
    base
  );
  const descriptionNode = extractElements(html2, ["div", "p"]).find((node) => /(?:^|\s)(?:description|entry-content|summary)(?:\s|$)/i.test(node.attrs.class || ""));
  const text = cleanText(html2);
  const title = titleFromHtml(html2, slug, text);
  const seriesHeading = extractElements(html2, ["h1", "h2"]).find((node) => /(?:^|\s)entry-title(?:\s|$)/i.test(node.attrs.class || "") || node.tag === "h1");
  const headingTitle = cleanText(seriesHeading?.text || "");
  const caption = text.match(/Season\s*(\d+)\s*Episode\s*(\d+)\s*[-–—]\s*([^|]{2,120})/i);
  const seasonEpisode = caption ? [null, caption[1], caption[2]] : title.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i) || slug.match(/\b(\d{1,2})x(\d{1,3})(?:\/|$)/i);
  const navBlock = extractElements(html2, "*").find((node) => /(?:^|\s)epsdsnv(?:\s|$)/i.test(node.attrs.class || ""))?.html || "";
  const navLinks = extractLinks(navBlock, base);
  const episodes = parseEpisodes(html2, base);
  const currentIndex = episodes.findIndex((item) => item.url === `${base}/episode/${slug}/` || item.url.includes(slug));
  const servers = parsePlayerServers(html2, base);
  const downloads = [...parseModalDownloads(html2, base), ...parseDownloadAnchors(html2, base)].filter((item, index, list) => list.findIndex((other) => other.url === item.url) === index);
  return {
    slug,
    url: slug ? `${base}/episode/${slug}/` : null,
    title,
    seriesTitle: (headingTitle && headingTitle !== title && !/\d{1,2}\s*x\s*\d{1,3}/i.test(headingTitle) ? headingTitle : title.replace(/\s*\d{1,2}\s*x\s*\d{1,3}\s*$/i, "")).trim(),
    seasonNumber: seasonEpisode ? Number(seasonEpisode[1]) : null,
    episodeNumber: seasonEpisode ? Number(seasonEpisode[2]) : null,
    image: poster.src,
    imageAlt: poster.alt,
    description: cleanText(descriptionNode?.innerHtml || ""),
    rating: extractRating(text),
    categories: extractTermLinks(html2, "categories"),
    cast: extractTermLinks(html2, "cast"),
    tags: extractTermLinks(html2, "tags"),
    languages: detectedLanguages(text),
    servers,
    downloads,
    navigation: {
      previousEpisode: navLinks.find((link) => /previous/i.test(link.title))?.href || episodes[currentIndex - 1]?.url || null,
      nextEpisode: navLinks.find((link) => /next/i.test(link.title))?.href || episodes[currentIndex + 1]?.url || null,
      seriesPage: navLinks.find((link) => /\/series\//i.test(link.href))?.href || null
    },
    episodes
  };
}
function parseListing(html2, base = "", { widgetId = null } = {}) {
  return {
    items: scrapeMediaList(html2, widgetId, base),
    pagination: scrapePagination(html2, base),
    title: extractElements(html2, ["h1", "h2"]).find((node) => /(?:^|\s)(?:entry-title|page-title|category-title)(?:\s|$)/i.test(node.attrs.class || ""))?.text || extractElements(html2, "title")[0]?.text || ""
  };
}

// src/scraper.js
var here = (() => {
  try {
    return (0, import_node_path2.dirname)((0, import_node_url.fileURLToPath)(void 0));
  } catch {
    return process.cwd();
  }
})();
var DEAD_HOSTS_FILE = (0, import_node_path2.join)(here, "..", "data", "dead-hosts.json");
function encodeSlug(slug) {
  const value = String(slug || "");
  try {
    return encodeURIComponent(decodeURIComponent(value));
  } catch {
    return encodeURIComponent(value);
  }
}
async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try {
        results[index] = await fn(items[index], index);
      } catch (err) {
        results[index] = { error: err?.message || "failed" };
      }
    }
  });
  await Promise.all(workers);
  return results;
}
var TooniboyScraper = class {
  constructor({ baseUrl = BASE_URL, site = "", cacheTtlMs = CACHE_TTL_MS, concurrency = RESOLVE_CONCURRENCY, deadHosts = null } = {}) {
    const profile = resolveSite(site || baseUrl);
    this.site = profile;
    this.baseUrl = String(site ? profile.baseUrl : baseUrl).replace(/\/+$/, "");
    this.cookieJar = new CookieJar();
    this.cache = new TtlCache({ ttlMs: cacheTtlMs });
    this.concurrency = concurrency;
    this.deadHosts = new Set(deadHosts || KNOWN_DEPRIORITIZED_HOSTS);
    this.loadedDeadHosts = false;
  }
  async loadDeadHosts() {
    if (this.loadedDeadHosts) return;
    this.loadedDeadHosts = true;
    for (const file of [DEAD_HOSTS_FILE, (0, import_node_path2.join)(process.cwd(), "data", "dead-hosts.json")]) {
      try {
        const raw = await (0, import_promises3.readFile)(file, "utf8");
        const parsed = JSON.parse(raw);
        for (const host of Object.keys(parsed?.hosts || {})) this.deadHosts.add(host.toLowerCase());
        break;
      } catch {
      }
    }
  }
  hostScore(url = "") {
    let host = "";
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      return 0;
    }
    if (this.deadHosts.has(host)) return -100;
    if (DOWNLOAD_HOST_RE.test(url)) return -50;
    return 0;
  }
  allowPrivate(url = "") {
    try {
      const target = new URL(url);
      const base = new URL(this.baseUrl);
      return target.hostname === base.hostname || ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
    } catch {
      return false;
    }
  }
  /** Fetch HTML for an on-site path with shared cookies + caching. */
  async getHtml(path, { cache = true, timeoutMs } = {}) {
    const url = /^https?:\/\//i.test(path) ? path : `${this.baseUrl}${path.startsWith("/") ? "" : "/"}${path}`;
    if (cache) {
      const hit = this.cache.get(url);
      if (hit) return { html: hit, url, cached: true };
    }
    const res = await fetchSitePage(url, {
      cookieJar: this.cookieJar,
      referer: `${this.baseUrl}/`,
      baseUrl: this.baseUrl,
      timeoutMs
    });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status || 0} fetching ${url}${res.blocked ? ` (${res.blocked})` : ""}`);
      err.status = res.status;
      err.blocked = res.blocked;
      throw err;
    }
    const html2 = res.text();
    if (cache) this.cache.set(url, html2);
    return { html: html2, url: res.finalUrl || url, cached: false };
  }
  /** The theme renders rails and schedule on /home; some sites put them on /. */
  async getHome() {
    let page;
    try {
      page = await this.getHtml(this.site.homePath || "/home");
    } catch {
      page = await this.getHtml(this.site.homeFallbackPath || "/");
    }
    return { url: page.url, ...parseHome(page.html, this.baseUrl) };
  }
  async search(query, page = 1) {
    const path = this.site.searchPath ? this.site.searchPath(query, page) : page > 1 ? `/s?q=${encodeURIComponent(query)}&page=${page}` : `/s?q=${encodeURIComponent(query)}`;
    const { html: html2 } = await this.getHtml(path);
    return { query, ...parseSearch(html2, this.baseUrl) };
  }
  async getSeries(slug) {
    const { html: html2, url } = await this.getHtml(`/series/${encodeSlug(slug)}/`);
    return { url, ...parseSeries(html2, this.baseUrl, slug) };
  }
  /** The theme's AJAX season fragment: /series/<slug>/season/<n> -> bare <li> nodes. */
  async getSeasonEpisodes(slug, season) {
    const { html: html2 } = await this.getHtml(`/series/${encodeSlug(slug)}/season/${season}`);
    return parseEpisodes(html2, this.baseUrl).map((episode) => ({ ...episode, seasonNumber: Number(season) }));
  }
  async getEpisode(slug, { resolve: resolve2 = false, timeoutMs = EMBED_TIMEOUT_MS, apiBase = "", cookie = "" } = {}) {
    const { html: html2, url } = await this.getHtml(`/episode/${encodeSlug(slug)}/`);
    const parsed = parseEpisode(html2, this.baseUrl, slug);
    if (!resolve2) return { url, ...parsed };
    return this.resolveEpisodeData({ url, ...parsed }, { timeoutMs, apiBase, cookie });
  }
  async getCatalog(page = 1) {
    const path = page > 1 ? `/series/page/${page}/` : "/series/";
    const { html: html2 } = await this.getHtml(path);
    return { page, ...parseListing(html2, this.baseUrl) };
  }
  async getCategory(path, page = 1) {
    const clean = String(path || "").replace(/^\/+|\/+$/g, "");
    const url = page > 1 ? `/category/${clean}/page/${page}/` : `/category/${clean}/`;
    const { html: html2 } = await this.getHtml(url);
    return { category: clean, ...parseListing(html2, this.baseUrl) };
  }
  async getLetter(letter, page = 1) {
    const clean = String(letter || "").trim().toLowerCase().slice(0, 1);
    const url = page > 1 ? `/letter/${clean}/page/${page}/` : `/letter/${clean}/`;
    const { html: html2 } = await this.getHtml(url);
    return { letter: clean, ...parseListing(html2, this.baseUrl) };
  }
  async getMovies(page = 1) {
    const url = page > 1 ? `/movies/page/${page}/` : "/movies/";
    const { html: html2 } = await this.getHtml(url);
    return { page, ...parseListing(html2, this.baseUrl) };
  }
  async resolveLink(url, { referer = null, cookie = "", ua = "", timeoutMs = EMBED_TIMEOUT_MS } = {}) {
    await this.loadDeadHosts();
    return resolveEmbed(url, {
      referer: referer || `${this.baseUrl}/`,
      cookie,
      ua,
      timeoutMs,
      allowPrivate: this.allowPrivate(url)
    });
  }
  /**
   * Resolve every iframe server and download mirror of an episode, rank them
   * by likelihood of actual playback, and attach playable URLs for every row.
   */
  async resolveEpisodeData(episode, { timeoutMs = EMBED_TIMEOUT_MS, apiBase = "", cookie = "" } = {}) {
    await this.loadDeadHosts();
    const raw = [
      ...(episode.servers || []).map((server) => ({ ...server, originalUrl: server.originalUrl || server.url })),
      ...(episode.downloads || []).map((download) => ({ ...download, originalUrl: download.originalUrl || download.url }))
    ];
    const seen = /* @__PURE__ */ new Set();
    const unique = raw.filter((item) => {
      if (!item.originalUrl || seen.has(item.originalUrl)) return false;
      seen.add(item.originalUrl);
      return true;
    });
    const resolved = await mapWithConcurrency(unique, this.concurrency, async (server) => {
      const result = await resolveEmbed(server.originalUrl, {
        referer: server.referer || episode.url || `${this.baseUrl}/`,
        cookie,
        timeoutMs,
        allowPrivate: this.allowPrivate(server.originalUrl)
      });
      const verified = result.status === "resolved" ? await verifyResolvedMedia(result, {
        episodeUrl: episode.url || `${this.baseUrl}/`,
        cookie: result.cookie || cookie,
        ua: result.userAgent || void 0,
        allowPrivate: (url) => this.allowPrivate(url)
      }) : {
        status: result.status,
        blockedBy: result.blockedBy,
        videoUrl: null,
        mediaUrls: [],
        probe: null
      };
      return { server, result: { ...result, ...verified } };
    });
    const servers = resolved.map(({ server, result }, index) => {
      const streamReferer = result.referer && !looksLikeMedia(result.referer) ? result.referer : result.iframeSrc || server.originalUrl;
      const streamUrl = result.videoUrl && apiBase ? `${apiBase}/stream?url=${encodeURIComponent(result.videoUrl)}&referer=${encodeURIComponent(streamReferer)}` + (result.cookie ? `&cookie=${encodeURIComponent(result.cookie)}` : "") + (result.userAgent ? `&ua=${encodeURIComponent(result.userAgent)}` : "") : null;
      const playUrl = apiBase ? `${apiBase}/player?url=${encodeURIComponent(server.originalUrl)}` : `/player?url=${encodeURIComponent(server.originalUrl)}`;
      const embedUrl = apiBase ? `${apiBase}/player/embed?url=${encodeURIComponent(server.originalUrl)}` : `/player/embed?url=${encodeURIComponent(server.originalUrl)}`;
      const working = result.status === "resolved";
      const embeddable = working || result.status !== "dead" && result.status !== "unreachable" && (!!result.iframeSrc || server.type === "embed" && result.ok);
      const hostScore = this.hostScore(server.originalUrl);
      return {
        index: index + 1,
        number: server.number || index + 1,
        name: server.name || "Server",
        language: server.language || (server.languages || []).join(", ") || "Default",
        languages: server.languages || detectedLanguagesFallback(server.language),
        quality: server.quality || "",
        originalUrl: server.originalUrl,
        videoUrl: result.videoUrl,
        mediaUrls: result.mediaUrls,
        iframeSrc: result.iframeSrc,
        streamUrl,
        playUrl,
        embedUrl,
        status: result.status,
        blockedBy: result.blockedBy,
        probe: result.probe,
        via: result.via,
        type: server.type || "embed",
        playback: working ? "stream" : embeddable ? "iframe" : "download",
        working,
        rank: (working ? 100 : embeddable ? 50 : 0) + hostScore + (server.type === "embed" ? 5 : 0)
      };
    });
    servers.sort((a, b) => b.rank - a.rank || a.index - b.index);
    servers.forEach((server, i) => {
      server.priority = i + 1;
    });
    return {
      ...episode,
      servers,
      stats: {
        totalServers: servers.length,
        resolved: servers.filter((s) => s.status === "resolved").length,
        playable: servers.filter((s) => s.working || s.playback === "iframe").length,
        blocked: servers.filter((s) => s.status === "blocked").length,
        dead: servers.filter((s) => s.status === "dead").length
      }
    };
  }
};
async function verifyResolvedMedia(result, { episodeUrl, cookie = "", ua = "", allowPrivate }) {
  const candidates = (result.mediaUrls || []).filter(Boolean).slice(0, 2);
  if (!candidates.length) {
    return { status: "unreachable", blockedBy: result.blockedBy || null, videoUrl: null, mediaUrls: [], probe: null };
  }
  const referer = result.referer || result.iframeSrc || episodeUrl;
  const probes = await Promise.all(candidates.map((url) => probeMediaUrl(url, {
    referer,
    cookie: cookie || result.cookie || "",
    ua,
    allowPrivate: allowPrivate(url),
    timeoutMs: 4e3
  }).catch((err) => ({ ok: false, status: 0, blockedBy: null, reason: err?.message || "probe failed" }))));
  const okIndex = probes.findIndex((p) => p.ok);
  if (okIndex >= 0) {
    return {
      status: "resolved",
      blockedBy: null,
      videoUrl: candidates[okIndex],
      mediaUrls: [candidates[okIndex]],
      probe: { ...probes[okIndex], checked: candidates.length }
    };
  }
  const blocked = probes.find((p) => p.blockedBy);
  const notFound = probes.find((p) => p.status === 404 || p.status === 410);
  const status = blocked ? "blocked" : notFound ? "dead" : "unreachable";
  return {
    status,
    blockedBy: blocked?.blockedBy || result.blockedBy || null,
    videoUrl: null,
    mediaUrls: [],
    probe: {
      ok: false,
      status: probes[0]?.status || 0,
      blockedBy: blocked?.blockedBy || null,
      reason: probes[0]?.reason || "probe failed",
      checked: candidates.length
    }
  };
}
function detectedLanguagesFallback(language) {
  if (!language) return [];
  return String(language).split(/[\s,–—-]+/).filter(Boolean);
}

// src/player.js
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);
}
var MEDIA_IN_HTML_RE = /https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4|webm|m4v)(?=$|[?#"'<>\s])/i;
function videoPlayerHtml({ videoUrl, poster = "", title = "Tooniboy Player", apiBase = "", referer = "" } = {}) {
  const isHls = /\.m3u8(?:$|[?#])/i.test(videoUrl);
  const proxied = apiBase ? `${apiBase}/stream?url=${encodeURIComponent(videoUrl)}${referer ? `&referer=${encodeURIComponent(referer)}` : ""}` : videoUrl;
  const safeTitle = escapeHtml(cleanText(title) || "Tooniboy Player");
  const safePoster = escapeHtml(poster);
  const src = escapeHtml(proxied);
  const hls = isHls ? `
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"></script>
<script>
(function(){
  var v=document.getElementById('tb-video'), src=${JSON.stringify(proxied)};
  if(window.Hls && Hls.isSupported()){
    var h=new Hls({enableWorker:true,lowLatencyMode:false});
    h.loadSource(src); h.attachMedia(v);
    h.on(Hls.Events.ERROR,function(_,d){ if(d.fatal){ h.destroy(); v.src=src; } });
  } else if(v.canPlayType('application/vnd.apple.mpegurl')) { v.src=src; }
})();
</script>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>html,body{margin:0;height:100%;background:#000;color:#fff}#tb-video{width:100%;height:100%;display:block;background:#000}</style>
</head><body><video id="tb-video" controls autoplay playsinline ${safePoster ? `poster="${safePoster}"` : ""}></video>
${isHls ? "" : `<script>document.getElementById('tb-video').src=${JSON.stringify(proxied)};</script>`}
${hls}</body></html>`;
}
function embedProxyHtml(html2, pageUrl, { apiBase = "" } = {}) {
  const source = String(html2 ?? "");
  const base = apiBase || "";
  let origin = "";
  try {
    origin = `${new URL(pageUrl).origin}/`;
  } catch {
  }
  const direct = source.match(MEDIA_IN_HTML_RE)?.[0];
  if (direct) {
    const absolute = absolutizeUrl(direct, pageUrl);
    if (absolute) {
      return videoPlayerHtml({ videoUrl: absolute, apiBase: base, referer: pageUrl });
    }
  }
  let out = source.replace(/<meta[^>]+http-equiv\s*=\s*["']?(?:content-security-policy|x-frame-options)["']?[^>]*>/gi, "").replace(/<base\b[^>]*>/gi, "");
  if (origin) out = out.replace(/<head([^>]*)>/i, `<head$1><base href="${escapeHtml(origin)}">`);
  out = out.replace(/<(iframe|frame|embed)\b([^>]*)>/gi, (tag, name, attrs) => {
    if (/\bX-Frame-Options\b/i.test(attrs)) return tag;
    const srcMatch = attrs.match(/\b(?:src|data-src|data-lazy-src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const raw = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3]) || "";
    const absolute = absolutizeUrl(raw, pageUrl);
    if (!absolute || /^(?:about:|javascript:|data:)/i.test(absolute)) return tag;
    const proxied = `${base}/player/embed?url=${encodeURIComponent(absolute)}`;
    const cleaned = attrs.replace(/\b(?:src|data-src|data-lazy-src)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/\bsandbox\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    return `<${name}${cleaned} src="${escapeHtml(proxied)}">`;
  });
  const booster = `<script>
(function(){
  var tick=0;
  function clean(){
    if(++tick>40) return;
    try{
      var kill=['.overlay','.popup','.ads','.ad-container','[id*=ads i]','[class*=ads i]','[class*=overlay i]','[class*=popup i]'];
      kill.forEach(function(s){document.querySelectorAll(s).forEach(function(e){if(e&&e.remove&&!e.querySelector('video,iframe'))e.remove();});});
      document.querySelectorAll('button,.play-btn,[class*=play i],a[class*=play i]').forEach(function(b){
        var t=(b.textContent||'')+(b.getAttribute('aria-label')||'')+(b.title||'');
        if(/^(?:play|watch|start|\u25B6|\u25BA)/i.test(t.trim())){try{b.click();}catch(e){}}
      });
      var v=document.querySelector('video');
      if(v && v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){});}
    }catch(e){}
  }
  document.addEventListener('DOMContentLoaded',clean);
  window.addEventListener('load',clean);
  setInterval(clean,1500);
})();
</script>`;
  if (/<\/body\s*>/i.test(out)) out = out.replace(/<\/body\s*>/i, `${booster}</body>`);
  else out += booster;
  return out;
}
function playerHtml({ servers = [], url = "", title = "Tooniboy Player", poster = "", apiBase = "" } = {}) {
  const list = servers.filter((server) => server.working || server.playback === "iframe" || server.originalUrl);
  const safeTitle = escapeHtml(cleanText(title) || "Tooniboy Player");
  if (!list.length && url) {
    const embedUrl = `${apiBase}/player/embed?url=${encodeURIComponent(url)}`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{width:100%;height:100%;border:0;display:block}</style>
</head><body><iframe src="${escapeHtml(embedUrl)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="no-referrer"></iframe></body></html>`;
  }
  const payload = list.map((server) => ({
    name: server.name || `Server ${server.index || 1}`,
    language: server.language || "",
    quality: server.quality || "",
    status: server.status || "",
    working: Boolean(server.working),
    streamUrl: server.streamUrl || (server.videoUrl ? `${apiBase}/stream?url=${encodeURIComponent(server.videoUrl)}&referer=${encodeURIComponent(server.originalUrl)}` : null),
    embedUrl: server.embedUrl || `${apiBase}/player/embed?url=${encodeURIComponent(server.originalUrl)}`,
    originalUrl: server.originalUrl
  }));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"></script>
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#0b0d12;color:#e8eaf0;font:14px system-ui,sans-serif}
#stage{position:relative;width:100%;height:100%;background:#000}
video,iframe{width:100%;height:100%;border:0;display:block;background:#000}
#bar{display:flex;gap:6px;padding:8px;overflow-x:auto;background:#141821;border-top:1px solid #262c38}
#bar button{white-space:nowrap;background:#202634;color:#e8eaf0;border:1px solid #323a4b;border-radius:6px;padding:6px 10px;cursor:pointer;font-size:12px}
#bar button.active{background:#e50914;border-color:#e50914;color:#fff}
#status{padding:6px 10px;font-size:12px;color:#9aa4b8;background:#141821}
#wrap{display:flex;flex-direction:column;height:100%}#stage{flex:1;min-height:240px}
</style></head><body>
<div id="wrap"><div id="stage"><video id="video" controls autoplay playsinline ${poster ? `poster="${escapeHtml(poster)}"` : ""}></video><iframe id="frame" style="display:none" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="no-referrer"></iframe></div>
<div id="status">Loading player\u2026</div><div id="bar"></div></div>
<script>
(function(){
  var servers=${JSON.stringify(payload).replace(/</g, "\\u003c")};
  var video=document.getElementById('video'),frame=document.getElementById('frame'),bar=document.getElementById('bar'),status=document.getElementById('status');
  var hls=null,current=-1,stall=null,attempted={};
  function setStatus(msg){status.textContent=msg;}
  function stop(){ if(stall){clearTimeout(stall);stall=null;} if(hls){try{hls.destroy();}catch(e){}hls=null;} video.removeAttribute('src'); video.load(); frame.style.display='none'; frame.removeAttribute('src'); }
  function failOver(reason){
    if(current<0) return;
    attempted[current]=true;
    setStatus('Server '+servers[current].name+' failed ('+reason+'). Trying next\u2026');
    for(var i=current+1;i<servers.length;i++){ if(!attempted[i]){ play(i); return; } }
    for(var j=0;j<current;j++){ if(!attempted[j]){ play(j); return; } }
    setStatus('No working server could be reached from this network.');
  }
  function play(index){
    if(!servers[index]){failOver('no source');return;}
    stop(); current=index;
    var s=servers[index];
    document.querySelectorAll('#bar button').forEach(function(b,i){b.classList.toggle('active',i===index);});
    setStatus('Playing '+s.name+(s.language?' \xB7 '+s.language:'')+(s.quality?' \xB7 '+s.quality:''));
    if(s.streamUrl){
      video.style.display='block'; frame.style.display='none';
      var isHls=/\\.m3u8(?:[?#]|$)/i.test(s.streamUrl);
      if(isHls && window.Hls && Hls.isSupported()){
        hls=new Hls({enableWorker:true});
        hls.loadSource(s.streamUrl); hls.attachMedia(video);
        hls.on(Hls.Events.ERROR,function(_,d){ if(d.fatal) failOver('HLS error'); });
      } else {
        video.src=s.streamUrl;
      }
      var p=video.play(); if(p&&p.catch)p.catch(function(){});
      stall=setTimeout(function(){ if(video.readyState<2) failOver('timeout'); },14000);
      video.onerror=function(){ failOver('media error'); };
      video.onloadeddata=function(){ if(stall){clearTimeout(stall);stall=null;} };
    } else {
      video.style.display='none'; frame.style.display='block';
      frame.src=s.embedUrl;
      stall=setTimeout(function(){ failOver('player timeout'); },16000);
      frame.onload=function(){ if(stall){clearTimeout(stall);stall=null;} };
    }
  }
  servers.forEach(function(s,i){
    var b=document.createElement('button');
    b.textContent=(i+1)+'. '+s.name+(s.working?' \u2713':'');
    b.onclick=function(){attempted={};play(i);};
    bar.appendChild(b);
  });
  if(servers.length) play(0); else setStatus('No servers available for this episode.');
  window.tbPlayServer=play;
})();
</script></body></html>`;
}
function errorPlayerHtml(message) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Player unavailable</title>
<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e8eaf0;font:14px system-ui,sans-serif;text-align:center;padding:24px}</style>
</head><body><div><h2>Player unavailable</h2><p>${escapeHtml(message || "Upstream request failed")}</p></div></body></html>`;
}

// src/server.js
var scraper = new TooniboyScraper();
var scrapers = /* @__PURE__ */ new Map([[scraper.baseUrl, scraper]]);
function scraperFor(url, req = {}) {
  const selector = param(url, "site") || req.headers["x-site"] || "";
  if (!selector) return scraper;
  const site = resolveSite(selector);
  if (site.baseUrl === scraper.baseUrl) return scraper;
  let instance = scrapers.get(site.baseUrl);
  if (!instance) {
    instance = new TooniboyScraper({ site: site.baseUrl, baseUrl: site.baseUrl });
    scrapers.set(site.baseUrl, instance);
  }
  return instance;
}
var json = (res, data, status = 200, extraHeaders = {}) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": status === 200 ? "public, max-age=60" : "no-store",
    ...extraHeaders
  });
  res.end(body);
};
var html = (res, body, status = 200) => {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Content-Security-Policy": "frame-ancestors *",
    "Cache-Control": "no-store"
  });
  res.end(body);
};
var ok = (res, data, stats, extraHeaders = {}) => json(res, {
  success: true,
  data,
  ...stats ? { stats } : {}
}, 200, extraHeaders);
var fail = (res, status, error, extra = {}) => json(res, { success: false, error, ...extra }, status);
function requestBase(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const proto = String(req.headers["x-forwarded-proto"] || (process.env.VERCEL ? "https" : "http")).split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || process.env.VERCEL_URL || `localhost:${PORT}`).split(",")[0].trim();
  return `${proto}://${host}`;
}
function param(url, name, fallback = "") {
  return url.searchParams.get(name) ?? fallback;
}
function normalizedUrl(req) {
  const headers = req.headers || {};
  const base = `http://${headers["x-forwarded-host"] || headers.host || "localhost"}`;
  let url;
  try {
    url = new URL(req.url || "/", base);
  } catch {
    url = new URL("/", base);
  }
  const matched = url.searchParams.get("__path") || headers["x-matched-path"];
  if (typeof matched === "string" && matched.startsWith("/") && !/^\/api\//.test(matched) && !/\.(?:js|cjs|mjs)$/.test(matched)) {
    try {
      url.pathname = new URL(matched, base).pathname;
    } catch {
    }
  }
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    url.pathname = url.pathname.slice(4) || "/";
  }
  if (/^\/index\.(?:js|mjs|cjs)$/.test(url.pathname)) url.pathname = "/";
  return url;
}
async function handleRequest(req, res) {
  req.headers ||= {};
  const url = normalizedUrl(req);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const apiBase = requestBase(req);
  const method = req.method || "GET";
  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,HEAD,OPTIONS",
      "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] || "*",
      "Access-Control-Max-Age": "86400"
    });
    res.end();
    return;
  }
  if (method !== "GET" && method !== "HEAD") {
    fail(res, 405, "Method not allowed. Use GET.");
    return;
  }
  if (path === "/" && !PUBLIC_URL) {
    try {
      const consoleHtml = await (0, import_promises4.readFile)((0, import_node_path3.join)(process.cwd(), "index.html"), "utf8");
      html(res, consoleHtml);
      return;
    } catch {
    }
  }
  if (path === "/" || path === "/health") {
    ok(res, {
      name: "TooniBoy-Api",
      baseUrl: scraper.baseUrl,
      sites: Object.values(SITES).map((site) => ({
        id: site.id,
        name: site.name,
        baseUrl: site.id === "tooniboy" ? BASE_URL : site.baseUrl,
        selector: `?site=${site.id}`
      })),
      status: "ok",
      endpoints: [
        "/home",
        "/search?q=",
        "/series/:slug",
        "/series/:slug/season/:n",
        "/episode/:slug",
        "/catalog",
        "/category/:path",
        "/letter/:letter",
        "/movies",
        "/embed?url=",
        "/stream?url=",
        "/player?url=",
        "/player/embed?url=",
        "/proxy?url="
      ]
    });
    return;
  }
  try {
    const sc = scraperFor(url, req);
    if (path === "/home") {
      ok(res, await sc.getHome());
      return;
    }
    if (path === "/search") {
      const q = param(url, "q");
      if (!q) {
        fail(res, 400, 'Parameter "q" is required.');
        return;
      }
      ok(res, await sc.search(q, Number(param(url, "page", "1")) || 1));
      return;
    }
    let m = path.match(/^\/series\/([^/]+)\/season\/(\d+)$/);
    if (m) {
      ok(res, { slug: m[1], season: Number(m[2]), episodes: await sc.getSeasonEpisodes(m[1], m[2]) });
      return;
    }
    m = path.match(/^\/series\/([^/]+)$/);
    if (m) {
      ok(res, await sc.getSeries(m[1]));
      return;
    }
    m = path.match(/^\/episode\/([^/]+)$/);
    if (m) {
      const resolve2 = param(url, "resolve", "1") !== "0";
      const data = await sc.getEpisode(m[1], {
        resolve: resolve2,
        apiBase,
        cookie: param(url, "cookie") || void 0
      });
      ok(res, data, data.stats, { "Cache-Control": "no-store" });
      return;
    }
    if (path === "/catalog") {
      ok(res, await sc.getCatalog(Number(param(url, "page", "1")) || 1));
      return;
    }
    if (path.startsWith("/category/")) {
      ok(res, await sc.getCategory(path.slice("/category/".length), Number(param(url, "page", "1")) || 1));
      return;
    }
    m = path.match(/^\/letter\/([^/]+)$/);
    if (m) {
      ok(res, await sc.getLetter(m[1], Number(param(url, "page", "1")) || 1));
      return;
    }
    if (path === "/movies") {
      ok(res, await sc.getMovies(Number(param(url, "page", "1")) || 1));
      return;
    }
    if (path === "/embed") {
      const target = param(url, "url");
      if (!target) {
        fail(res, 400, 'Parameter "url" is required.');
        return;
      }
      const result = await sc.resolveLink(target, {
        referer: param(url, "referer") || void 0,
        cookie: param(url, "cookie") || void 0,
        ua: param(url, "ua") || void 0
      });
      if (param(url, "json") === "1") {
        const streamReferer = result.referer || result.iframeSrc || target;
        ok(res, {
          ...result,
          streamUrl: result.videoUrl ? `${apiBase}/stream?url=${encodeURIComponent(result.videoUrl)}&referer=${encodeURIComponent(streamReferer)}` + (result.cookie ? `&cookie=${encodeURIComponent(result.cookie)}` : "") + (result.userAgent ? `&ua=${encodeURIComponent(result.userAgent)}` : "") : null,
          playUrl: `${apiBase}/player?url=${encodeURIComponent(target)}`,
          embedUrl: `${apiBase}/player/embed?url=${encodeURIComponent(target)}`
        }, void 0, { "Cache-Control": "no-store" });
      } else {
        res.writeHead(302, { Location: result.redirectTarget, "Access-Control-Allow-Origin": "*" });
        res.end();
      }
      return;
    }
    if (path === "/stream") {
      const target = param(url, "url");
      if (!target) {
        fail(res, 400, 'Parameter "url" is required.');
        return;
      }
      const result = await proxyStream(target, {
        base: apiBase,
        referer: param(url, "referer"),
        cookie: param(url, "cookie"),
        range: req.headers.range || "",
        inboundCookie: req.headers.cookie || "",
        ua: param(url, "ua") || req.headers["user-agent"] || "",
        allowPrivate: sc.allowPrivate(target)
      });
      if (!result.ok) {
        fail(res, result.status, result.body.error || "Stream unavailable", result.body);
        return;
      }
      const headers = { ...result.headers, "Content-Length": Buffer.byteLength(result.body) };
      res.writeHead(result.status, headers);
      if (method === "HEAD") res.end();
      else res.end(result.body);
      return;
    }
    if (path === "/player/embed") {
      const target = param(url, "url");
      if (!target) {
        html(res, errorPlayerHtml("Missing url parameter"), 400);
        return;
      }
      if (!/^https?:\/\//i.test(target)) {
        html(res, errorPlayerHtml("Invalid url parameter"), 400);
        return;
      }
      if (looksLikeMedia(target)) {
        html(res, videoPlayerHtml({
          videoUrl: target,
          apiBase,
          referer: param(url, "referer"),
          title: param(url, "title")
        }));
        return;
      }
      const response = await fetchWithWalls(target, {
        referer: param(url, "referer") || `${sc.baseUrl}/`,
        allowPrivate: sc.allowPrivate(target)
      });
      if (!response.ok) {
        html(res, errorPlayerHtml(`Upstream HTTP ${response.status} (${response.blocked || "unreachable"})`), 502);
        return;
      }
      html(res, embedProxyHtml(response.text(), response.finalUrl || target, { apiBase }));
      return;
    }
    if (path === "/player") {
      const slug = param(url, "slug");
      const target = param(url, "url");
      let servers = [];
      let title = param(url, "title") || "Tooniboy Player";
      let poster = param(url, "poster");
      if (slug) {
        const episode = await sc.getEpisode(slug, {
          resolve: true,
          apiBase,
          cookie: param(url, "cookie") || void 0
        });
        servers = episode.servers || [];
        title = param(url, "title") || episode.title || title;
        poster = poster || episode.image || "";
      } else if (param(url, "servers")) {
        try {
          servers = JSON.parse(param(url, "servers"));
        } catch {
        }
      }
      html(res, playerHtml({ servers, url: target, title, poster, apiBase }));
      return;
    }
    if (path === "/proxy") {
      const target = param(url, "url");
      if (!target) {
        fail(res, 400, 'Parameter "url" is required.');
        return;
      }
      const response = await fetchWithWalls(target, {
        referer: param(url, "referer") || `${sc.baseUrl}/`,
        allowPrivate: sc.allowPrivate(target)
      });
      if (!response.ok) {
        fail(res, 502, `Upstream HTTP ${response.status} (${response.blocked || "unreachable"})`);
        return;
      }
      html(res, embedProxyHtml(response.text(), response.finalUrl || target, { apiBase }));
      return;
    }
    fail(res, 404, `Unknown route: ${path}`);
  } catch (err) {
    fail(res, err.blocked ? 502 : 500, err.message, {
      blocked: err.blocked || null,
      status: err.status || void 0
    });
  }
}
if (process.argv[1] && void 0) {
  startServer();
}

// api/vercel-entry.js
var vercel_entry_default = handleRequest;

const __vercelHandler = module.exports.default || module.exports;
module.exports = __vercelHandler;
module.exports.default = __vercelHandler;
