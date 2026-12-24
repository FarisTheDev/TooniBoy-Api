# TooniBoy-Api

A zero-dependency Node.js scraper + playback API for **https://tooniboy.xyz/** and **https://animesalt.cx/**.

It scrapes the catalogue (home rails, weekly schedule, search, series, seasons, episodes, categories, letters, movies), resolves every third-party player and download mirror into playable media, and serves a framable player with automatic server failover.

```
npm start                     # HTTP API on 0.0.0.0:3000
npm test                      # 52 offline tests (fixtures + local mock servers)
npm run verify:players        # prove which players actually start media
```

No `npm install` is required for the core scraper (Node.js >= 18.17). Optional integrations (`undici` proxy, Playwright, Puppeteer) are loaded only when enabled.

---

## Why players normally break (and what this does)

| Wall / failure | Handling |
|---|---|
| UA / TLS / `Sec-Fetch-*` bot checks | Browser-faithful headers with accurate `Sec-Fetch-Site`, `Sec-Fetch-Mode`, `Sec-Fetch-Dest`, `Referer` chain and rotating realistic UAs |
| Hotlink protection | Real `Referer` + `Origin` of the parent player page sent on every embed and media hop; optional `Cookie` forwarding |
| Session / clearance cookies | Per-host `CookieJar` absorbs `Set-Cookie` across redirects and nested embeds |
| Cloudflare / soft challenges | Challenge classification (`cloudflare`, `challenge`, `bot-wall`, `rate-limit`), backoff + retry, optional [FlareSolverr](https://github.com/FlareSolverr/FlareSolverr) (`FLARESOLVERR_URL`), optional headless Chromium (`BROWSER_FALLBACK=1`) |
| Lazy / tabbed iframes | Reads `src`, `data-src`, `data-lazy-src`, `data-embed`, `data-original`, `data-url` and pairs them with language/server switchers |
| Nested iframe chains | Follows wrapper → wrapper → player up to `MAX_EMBED_HOPS` (4) with a hard time budget |
| JS redirects / meta refresh | `window.location.href`, `location.replace()`, `<meta http-equiv="refresh">` |
| Packed JW Player configs | Pure string decoding of Dean Edwards-packed scripts (no `eval`) |
| Player JSON APIs | Replays same-origin `POST /api/stream {filecode}` when the player has no static source |
| Download-page hosts | Converts known `/d/` or `/dl/` links to candidate `/e/` or `/embed/` player URLs and probes them; keeps the original link selectable |
| `X-Frame-Options` / CSP framing blocks | `/player` and `/player/embed` serve everything from your own origin, strip framing headers/CSP, inject a `<base>` tag and recursively proxy nested iframes |
| Click-to-play overlays | Booster script dismisses overlay/ad layers and presses play |
| No CORS on stream CDNs | `/stream` proxies media with `Access-Control-Allow-Origin: *`, rewrites every HLS playlist URI (segments, keys, maps, audio variants) and forwards `Range` for seeking |
| TLS-fingerprint bot walls | When Node fetch draws a Cloudflare TLS challenge, replays the same browser request through the system `curl` binary (zero npm dependencies; `CURL_FALLBACK=0` to disable) |
| Multi-language audio pickers | Expands `player.php?data=` base64 JSON into one server per audio language (e.g. Anime Salt Abyss Hindi/Tamil/Telugu/English/Japanese) |
| VPlayer / Ravok HLS APIs | Replays the same-origin `POST /player/index.php?data=<id>&do=getVideo {hash, r}` request to obtain the real `videoSource` HLS URL |
| Dead / expired servers | Status classification (`dead`, `blocked`, `unreachable`, `no-media`), ranking of working servers first, automatic failover in the browser player, `data/dead-hosts.json` feedback loop |

**Honest limits:** this handles standard scraping walls and hotlink/iframe restrictions. It does not defeat CAPTCHAs, DRM, paywalls, or ISP-level blocks; a few third-party hosts expire links or geo-block datacenter IPs. That is why the player exposes *all* discovered servers, ranks working ones first, and fails over automatically, and why `npm run verify:players` measures real playback instead of assuming it.

---

## Quick start

```bash
npm start
curl http://localhost:3000/health
curl "http://localhost:3000/search?q=naruto"
curl "http://localhost:3000/episode/black-torch-1x12?resolve=1"

# Anime Salt (every route accepts ?site=animesalt or ?site=https://animesalt.cx)
curl "http://localhost:3000/home?site=animesalt"
curl "http://localhost:3000/episode/spy-x-family-1x1?site=animesalt&resolve=1"
```

Open `http://localhost:3000/player?slug=black-torch-1x12` in a browser to watch with automatic player failover.

### CLI scraper

```bash
node src/cli.js home
node src/cli.js search "spy x family"
node src/cli.js series spy-x-family
node src/cli.js season spy-x-family 1
node src/cli.js episode black-torch-1x12 --resolve
node src/cli.js resolve "https://rubystm.com/d/1twcfs4iruhg.html"
node src/cli.js crawl --limit 20 --episodes 3 -o anime.json
```

### Verify that every player really works

```bash
# HTTP check: confirms /stream returns media bytes / playlists, not challenge HTML
npm run verify:players -- --api http://localhost:3000 --limit 10

# Real browser check (npm i -D puppeteer): watches network for m3u8/mp4/segments
npm run verify:players -- --backend puppeteer --write-dead
```

`--write-dead` updates `data/dead-hosts.json`; those hosts stay selectable but are ranked behind known-working hosts.

---

## Deploy to Vercel

`vercel.json` + `api/index.js` expose the exact same Node handler as a Vercel Function. `api/index.js` is a self-contained CommonJS bundle (`npm run build:vercel`) scoped by `api/package.json`, so it has zero relative imports or ESM launcher pitfalls; `vercel.json` rewrites all routes to it with `maxDuration: 60` for player resolution. Import the repo in Vercel (or run `npx vercel --prod`) and the deployment works at your `*.vercel.app` URL:

```bash
curl https://tooniboy-api.vercel.app/health
curl "https://tooniboy-api.vercel.app/episode/black-torch-1x12?resolve=1"
```

`PUBLIC_URL` is derived automatically from `x-forwarded-host` / `x-forwarded-proto` (or `VERCEL_URL`), so generated `streamUrl` / `playUrl` / `embedUrl` point to your deployment.

---

## Configuration

Copy `.env.example` to `.env` (or export variables). All settings are read at startup:

| Variable | Default | Purpose |
|---|---|---|
| `BASE_URL` | `https://tooniboy.xyz` | Default upstream site |
| `CURL_FALLBACK` | `1` | Replay TLS-challenged requests via system `curl` (zero npm deps) |
| `HOST` / `PORT` | `0.0.0.0` / `3000` | Bind address |
| `PUBLIC_URL` | auto from request | Origin used in generated `streamUrl`/`playUrl`/`embedUrl` |
| `TIMEOUT_MS` / `EMBED_TIMEOUT_MS` | `20000` / `12000` | Page / player resolution timeouts |
| `CONCURRENCY` | `6` | Parallel player resolutions per episode |
| `CACHE_TTL_MS` | `300000` | HTML cache TTL |
| `HTTP_PROXY` / `HTTPS_PROXY` | — | Outbound proxy (install `undici`) |
| `FLARESOLVERR_URL` | — | Self-hosted FlareSolverr endpoint for JS challenges |
| `BROWSER_FALLBACK` | `0` | Browser fallback for JS-only players; tries **Playwright then Puppeteer** (`npm i -D playwright` or `puppeteer`) |
| `BROWSER_HEADLESS` | `1` | Set `0` for headed Chrome via Xvfb/VNC (better against Cloudflare) |
| `BROWSER_PROFILE_DIR` | — | Persistent Chromium profile dir so `cf_clearance` survives across requests |
| `BROWSER_USER_AGENT` | Chrome UA | UA used by the browser and propagated with solved cookies |
| `PLAYWRIGHT_CHROME_PATH` / `PUPPETEER_EXECUTABLE_PATH` | — | Custom Chromium binary (also accepted as `BROWSER_PATH`) |
| `PLAYER_RULES_JSON` | — | Extra download → player URL conversion rules |
| `USER_AGENTS` | 4 Chrome UAs | Comma-separated UA rotation pool |

---

## API overview

See [API.md](API.md) for the full reference. In short:

- **Catalogue:** `/home`, `/search?q=`, `/series/:slug`, `/series/:slug/season/:n`, `/episode/:slug`, `/catalog`, `/category/:path`, `/letter/:letter`, `/movies`
- **Site selection:** add `?site=animesalt` (or any mirror URL) to catalogue/playback routes; `x-site` header also works.
- **Playback:** `/embed?url=&referer=&cookie=`, `/stream?url=&referer=&cookie=`, `/player?slug=&cookie=`, `/player?url=`, `/player/embed?url=`, `/proxy?url=`

`cookie=` accepts a browser-session `cf_clearance` (or other clearance cookies) for hosts that challenge serverless IPs; it is propagated to the embed walk, pre-flight probe and generated `streamUrl`. **VPS/local use only** — query-string cookies appear in proxy logs, and Cloudflare binds `cf_clearance` to the IP/UA that solved the challenge, so a cookie obtained on your PC will not work from Vercel.

`/stream`, `/embed`, `/player` and `/player/embed` enforce an SSRF guard: only public http(s) targets are fetched, redirects are validated hop-by-hop, and private/loopback/link-local/metadata addresses are rejected.

---

## Project layout

```
src/
  config.js    env configuration, player URL conversion rules
  http.js      hardened fetch, headers, cookie jar, challenge detection, retries, SSRF guard
  html.js      dependency-free HTML tree parser + theme helpers
  parsers.js   home / search / series / season / episode / listing parsers
  embed.js     iframe chain walker, packer decoder, JSON API probe, headless fallback
  stream.js    CORS media proxy + HLS playlist rewriting
  player.js    framable universal player, recursive embed proxy, automatic failover
  cache.js     bounded TTL cache
  scraper.js   high-level client + episode player resolution & ranking
  server.js    HTTP API server
  cli.js       CLI scraper
scripts/
  verify-players.mjs   real playback verification + dead-host report
  smoke.mjs            live endpoint smoke test
test/
  fixtures/*.html      realistic theme markup
  *.test.js            31 offline tests including full end-to-end mock upstream
data/
  dead-hosts.json      generated list of hosts that failed playback
```

## Legal / ethical note

Use this against sites and content you are permitted to access, respect the upstream's terms and rate limits, and do not use it to circumvent DRM, CAPTCHAs, or paywalls. This project indexes publicly visible links, similar to the upstream site's own disclaimer.
