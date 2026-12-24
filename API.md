# API Reference

Base URL: `http://localhost:3000` (configurable via `HOST`, `PORT`, `PUBLIC_URL`).
All endpoints accept `GET` / `HEAD`, answer `OPTIONS` preflight, and send `Access-Control-Allow-Origin: *`.

Success envelope: `{ "success": true, "data": { ... }, "stats": { ... } }`
Error envelope: `{ "success": false, "error": "...", ... }`

### Site selection
Every route accepts `site=animesalt` (or `site=https://animesalt.cx`, or any custom mirror URL) as a query parameter, or an `x-site` header. Built-in sites are listed in `/health` as `data.sites[]`:

- `tooniboy` → `https://tooniboy.xyz` (or `BASE_URL`) — default
- `animesalt` → `https://animesalt.cx` — WordPress "Fresh Drops" / "Most-Watched" rails, `?s=` search, and `player.php?data=` multi-language Abyss feeds expanded into individual servers

```bash
curl "http://localhost:3000/home?site=animesalt"
curl "http://localhost:3000/search?q=naruto&site=animesalt"
curl "http://localhost:3000/episode/spy-x-family-1x1?site=animesalt&resolve=1"
```

---

## Catalogue

| Route | Description |
|---|---|
| `GET /` / `GET /health` | Service status, upstream URL, endpoint list |
| `GET /home` | `latestEpisodes`, `latestSeries`, `latestMovies`, `randomSeries`, `randomMovies`, `schedule` (`scheduleObj`), `navigation`, `media` |
| `GET /search?q=<query>&page=<n>` | Search results (scoped to `#aa-movies`) + `pagination` |
| `GET /series/:slug` | Title, poster, backdrop, description, rating, year, status, duration, categories, tags, cast, directors, seasons, episodes, pagination, languages |
| `GET /series/:slug/season/:n` | AJAX season fragment → `{ slug, season, episodes[] }` |
| `GET /episode/:slug?resolve=1\|0` | Episode metadata, all resolved `servers[]`, sibling `episodes[]`, `navigation`, `stats` |
| `GET /catalog?page=<n>` | Series catalogue |
| `GET /category/:path*` | Category listing (e.g. `/category/action/`) |
| `GET /letter/:a-z` | Alphabetical listing |
| `GET /movies?page=<n>` | Movie listing |

### Media item
```jsonc
{
  "id": "post-201",
  "title": "SPY x FAMILY",
  "image": "https://image.tmdb.org/t/p/w500/cH9ASljQhRKGMsN8LG6Ldexz0I0.jpg",
  "rating": "8.553",
  "url": "https://tooniboy.xyz/series/spy-x-family/",
  "categories": ["action", "comedy"],
  "tags": ["spy-x-family"],
  "cast": ["atsumi-tanezaki"],
  "year": "2022",
  "contentType": "series"
}
```

### Resolved episode server
```jsonc
{
  "index": 1, "number": 1, "priority": 1,
  "name": "Ruby", "language": "Hindi", "languages": ["Hindi", "English"], "quality": "1080p",
  "originalUrl": "https://rubystm.com/e/1twcfs4iruhg.html",
  "videoUrl": "https://cdn.example/hls/master.m3u8",
  "streamUrl": "http://localhost:3000/stream?url=https%3A%2F%2Fcdn.example%2Fhls%2Fmaster.m3u8&referer=...",
  "playUrl": "http://localhost:3000/player?url=https%3A%2F%2Frubystm.com%2Fe%2F1twcfs4iruhg.html",
  "embedUrl": "http://localhost:3000/player/embed?url=https%3A%2F%2Frubystm.com%2Fe%2F1twcfs4iruhg.html",
  "status": "resolved",        // resolved | no-media | blocked | dead | unreachable | timeout
  "blockedBy": null,           // cloudflare | challenge | bot-wall | rate-limit
  "probe": { "ok": true, "status": 206, "checked": 1 },
  "playback": "stream",        // stream | iframe | download
  "type": "embed",             // embed | download
  "working": true,
  "rank": 105
}
```

`working: true` and `status: "resolved"` are only set after a live `Range: bytes=0-1023` pre-flight probe confirms the URL serves real media (not a 404 or an HTML anti-bot challenge). Failed probes downgrade the row to `blocked` (with `blockedBy`), `dead`, or `unreachable`, clear `videoUrl`/`streamUrl`, and rank it last. `/episode` and `/embed?json=1` send `Cache-Control: no-store` so statuses are never served from a stale cache.

Servers are sorted with working (`resolved`) first, then embeddable pages, then download-only mirrors; known dead hosts are ranked last.

---

## Playback

### `GET /embed?url=<link>&referer=<page>&json=1`
Resolves any embed or download link to direct media: `videoUrl`, `mediaUrls`, `iframeSrc`, `streamUrl`, `playUrl`, `embedUrl`, `status`, `blockedBy`, `via`, `candidatesTried`, `hops`.
Without `json=1`, responds with a `302` to `redirectTarget` (direct media first, then deepest player iframe).

```bash
curl "http://localhost:3000/embed?url=https%3A%2F%2Frubystm.com%2Fd%2F1twcfs4iruhg.html&json=1"
```

### `GET /stream?url=<media>&referer=<player>&cookie=<cookie>`
CORS media proxy. Accepts `Range` for seeking; re-serves HLS playlists with every segment/key/map/variant URI rewritten back through `/stream` and every binary response unchanged.
Refuses private/loopback/metadata targets and non-media URLs (`400`). If an upstream anti-bot wall refuses the request, returns HTTP `403` JSON `{ success: false, status: "blocked", blockedBy, upstreamStatus, error }` instead of challenge HTML.

```js
// hls.js
hls.loadSource(server.streamUrl);
hls.attachMedia(video);
```

### `GET /player?slug=<episode-slug>` or `GET /player?url=<link>`
Framable HTML player served from your own origin. With `slug`, loads all resolved episode servers, starts with the best one, shows a server selector, and automatically fails over on HLS/media errors or a 14–16 s stall timeout. With `url`, wraps the link through `/player/embed`.
Optional `title`, `poster`, `servers` (JSON array) parameters.

```html
<iframe src="http://localhost:3000/player?slug=black-torch-1x12"
        allow="autoplay; fullscreen; encrypted-media" allowfullscreen
        referrerpolicy="no-referrer"></iframe>
```

### `GET /player/embed?url=<page>&referer=<page>`
Recursive embed proxy: strips CSP / `X-Frame-Options` meta tags, injects `<base href="<original origin>/">`, rewrites every nested iframe through `/player/embed`, and plays directly if the page contains a direct media URL. Sends the parent page as `Referer` to defeat hotlink checks.

### `GET /proxy?url=<page>`
Same-origin HTML proxy (same rewriting as `/player/embed`), returning JSON errors for invalid/blocked targets.

---

## Status codes

| Status | Meaning |
|---|---|
| `200` | Success (or playable media from `/stream`) |
| `302` | `/embed` redirect to resolved playable target |
| `400` | Missing/invalid parameter, SSRF guard, non-media `/stream` target |
| `403` | Upstream anti-bot wall on `/stream` (with `blockedBy`) |
| `404` | Unknown route |
| `405` | Non-GET/HEAD/OPTIONS request |
| `500` | Parse/internal error |
| `502` | Upstream fetch failure / challenge on page routes (includes `blocked`) |
