import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { resolveSite } from '../src/config.js';
import { decodePlayerPhpData } from '../src/embed.js';
import { parseEpisode, parseHome, parseSearch, parseSeries } from '../src/parsers.js';

const ABYSS_LANGS = [
  ['Hindi', 'sguZraTLy'], ['Tamil', 'WQtv9oKVS'], ['Telugu', 'N05sLkDPn'],
  ['English', 'mFz3zqOAU'], ['Japanese', 'fobAUQ8bu'],
];

const VIDEO_ID = '5c936263f3428a40227908d5a3847c0b';

const chartItem = (url, title, img) => `
  <div class="chart-item">
    <div class="chart-number">1</div>
    <a href="${url}" class="chart-poster"><img data-src="${img}" alt="Image ${title}" src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" class="lazyload"></a>
    <div class="chart-title">${title}</div>
  </div>`;

function homeHtml() {
  return `<!doctype html><html><head><title>Anime Salt</title></head><body>
    <h3 class="section-title">Most-Watched Series</h3>
    <div class="aa-cn" id="torofilm_wdgt_popular-3-aa-top"><div class="chart-content">
      ${chartItem('https://animesalt.cx/series/naruto-shippuden/', 'Naruto Shippuden', '//image.tmdb.org/t/p/w500/naruto.jpg')}
      ${chartItem('https://animesalt.cx/series/jujutsu-kaisen/', 'Jujutsu Kaisen', '//image.tmdb.org/t/p/w500/jjk.jpg')}
    </div></div>
    <h3 class="section-title">Most-Watched Films</h3>
    <div class="aa-cn" id="torofilm_wdgt_popular-5-aa-top"><div class="chart-content">
      ${chartItem('https://animesalt.cx/movies/demon-slayer-infinity-castle/', 'Demon Slayer: Infinity Castle', '//image.tmdb.org/t/p/w500/ds.jpg')}
    </div></div>
    <h3 class="section-title">Fresh Drops</h3>
    <div class="swiper-container latest-ep-swiper-container"><div class="swiper-wrapper">
      <div class="swiper-slide latest-ep-swiper-slide"><li><article class="post dfx fcl movies">
        <div class="post-thumbnail"><figure><img data-src="//image.tmdb.org/t/p/w500/detective.jpg" alt="Image The Detective Is Already Dead" src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" class="lazyload"></figure></div>
        <header class="entry-header"><h2 class="entry-title">The Detective Is Already Dead</h2></header>
        <a href="https://animesalt.cx/series/the-detective-is-already-dead/" class="lnk-blk"></a>
      </article></li></div>
    </div></div>
  </body></html>`;
}

function searchHtml() {
  return `<!doctype html><html><body><ul class="post-lst">
    <li id="post-2543" class="post-2543 series"><article class="post dfx fcl series">
      <div class="post-thumbnail"><figure><img data-src="//image.tmdb.org/t/p/w500/boruto.jpg" alt="Image Boruto: Naruto Next Generations" src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" class="lazyload"></figure></div>
      <header class="entry-header"><h2 class="entry-title">Boruto: Naruto Next Generations</h2></header>
      <a href="https://animesalt.cx/series/boruto-naruto-next-generations/" class="lnk-blk"></a>
    </article></li>
    <li id="post-2544" class="post-2544 series"><article class="post dfx fcl series">
      <div class="post-thumbnail"><figure><img data-src="//image.tmdb.org/t/p/w500/naruto.jpg" alt="Image Naruto Shippuden" src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" class="lazyload"></figure></div>
      <header class="entry-header"><h2 class="entry-title">Naruto Shippuden</h2></header>
      <a href="https://animesalt.cx/series/naruto-shippuden/" class="lnk-blk"></a>
    </article></li>
  </ul></body></html>`;
}

function seriesHtml(base) {
  return `<!doctype html><html><head><title>Spy x Family - Anime Salt</title></head><body>
    <h1>Spy x Family</h1><div>3 Seasons - 25 Episodes - 24 min - 2022</div>
    <li><a href="${base}/episode/spy-x-family-1x1/">S1E1</a><img data-src="//image.tmdb.org/t/p/w500/sxf.jpg" alt="Image Spy x Family"></li>
    <li><a href="${base}/episode/spy-x-family-1x2/">S1E2</a><img data-src="//image.tmdb.org/t/p/w500/sxf.jpg" alt="Image Spy x Family"></li>
  </body></html>`;
}

/** Faithful Anime Salt episode markup against a local mock upstream. */
function episodeHtml(base) {
  const data = Buffer.from(JSON.stringify(
    ABYSS_LANGS.map(([language, slug]) => ({ language, link: `${base}/embed/abyss/${slug}` })),
  ), 'utf8').toString('base64');
  const plyr = `${base}/wp-content/themes/torofilm/public/plyr/player.php?data=${encodeURIComponent(data)}`;
  const megaRow = num => `<tr><td><span class="num">#0${num}</span> Mega</td><td>Multi-Audio</td><td><span>${[480, 720, 1080][num - 1]}p</span></td>
    <td><a rel="nofollow" target="_blank" href="${base}/?trdownload=${num + 1}&#038;t=ser&#038;trid=11470 class="btn sm rnd blk">Download</a></td></tr>`;
  return `<!doctype html><html><head><title>Operation Strix - Anime Salt</title></head><body>
    <h1>Spy x Family</h1>
    <div>Season 1 Episode 1 - Operation Strix</div>
    <div class="server-section"><div class="server-grid">
      <div class="server-btn active" onclick="changeServer(0)"><div class="server-name">SERVER 1</div><div class="server-info">MyStream</div></div>
      <div class="server-btn " onclick="changeServer(1)"><div class="server-name">SERVER 2</div><div class="server-info">Abyss</div></div>
    </div></div>
    <aside class="video-player aa-cn" id="aa-options">
      <div id="options-0" class="video aa-tb hdd on"><iframe src="${base}/embed/ravok" data-src="${base}/embed/ravok"></iframe></div>
      <div id="options-1" class="video aa-tb hdd"><iframe data-src="${plyr}"></iframe></div>
    </aside>
    <table>${megaRow(1)}${megaRow(2)}${megaRow(3)}</table>
    <li><a href="${base}/episode/spy-x-family-1x1/"><img data-src="//image.tmdb.org/t/p/w500/sxf.jpg" alt="Image Spy x Family">Operation Strix</a></li>
  </body></html>`;
}

test('site profiles resolve built-in sites and custom mirrors', () => {
  assert.equal(resolveSite('animesalt').baseUrl, 'https://animesalt.cx');
  assert.equal(resolveSite('https://animesalt.cx/').id, 'animesalt');
  assert.equal(resolveSite('ANIMESALT.CX').id, 'animesalt');
  assert.equal(resolveSite('tooniboy').id, 'tooniboy');
  assert.equal(resolveSite('http://127.0.0.1:9999').baseUrl, 'http://127.0.0.1:9999');
  assert.equal(resolveSite('').id, 'tooniboy');
});

test('Anime Salt home, search and series parsers read Torofilm rails and clean titles', () => {
  const base = 'https://animesalt.cx';
  const home = parseHome(homeHtml(), base);
  assert.equal(home.latestEpisodes.length, 1);
  assert.equal(home.latestEpisodes[0].title, 'The Detective Is Already Dead');
  assert.equal(home.latestSeries.length, 2);
  assert.equal(home.latestSeries[0].title, 'Naruto Shippuden');
  assert.equal(home.latestMovies.length, 1);
  assert.equal(home.latestMovies[0].title, 'Demon Slayer: Infinity Castle');
  assert.equal(home.media.length, 4);

  const search = parseSearch(searchHtml(), base);
  assert.deepEqual(search.results.map(r => r.title), [
    'Boruto: Naruto Next Generations', 'Naruto Shippuden',
  ]);
  assert.equal(search.results[0].image, 'https://image.tmdb.org/t/p/w500/boruto.jpg');

  const series = parseSeries(seriesHtml(base), base, 'spy-x-family');
  assert.equal(series.title, 'Spy x Family');
  assert.equal(series.episodes.length, 2);
});

test('Anime Salt episode parser expands player.php into all five language feeds', () => {
  const base = 'https://animesalt.cx';
  const data = Buffer.from(JSON.stringify(
    ABYSS_LANGS.map(([language, slug]) => ({ language, link: `https://player.abyssplayer.com/${slug}` })),
  )).toString('base64');
  assert.equal(decodePlayerPhpData(`https://animesalt.cx/wp-content/themes/torofilm/public/plyr/player.php?data=${encodeURIComponent(data)}`).length, 5);
  const html = episodeHtml(base).replace(/data=[^"]+/, `data=${encodeURIComponent(data)}`);
  const ep = parseEpisode(html, base, 'spy-x-family-1x1');
  assert.equal(ep.title, 'Operation Strix');
  assert.equal(ep.seriesTitle, 'Spy x Family');
  assert.equal(ep.seasonNumber, 1);
  assert.equal(ep.episodeNumber, 1);
  assert.equal(ep.servers.length, 6);
  assert.deepEqual(ep.servers.map(s => s.language),
    ['Default', 'Hindi', 'Tamil', 'Telugu', 'English', 'Japanese']);
  assert.equal(ep.servers[0].name, 'MyStream');
  assert.equal(ep.servers[1].name, 'Abyss');
  assert.equal(ep.downloads.length, 3);
  assert.equal(ep.downloads[0].url, 'https://animesalt.cx/?trdownload=2&t=ser&trid=11470');
});

let upstream, api, base, apiBase;
let startServer, TooniboyScraper;

test.before(async () => {
  upstream = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    const send = (body, type = 'text/html; charset=utf-8', status = 200) => {
      res.writeHead(status, { 'Content-Type': type });
      res.end(body);
    };
    if (path === '/' && url.searchParams.has('trdownload')) return send('<h1>404</h1>', 'text/html', 404);
    if (path === '/' && url.searchParams.has('s')) return send(searchHtml());
    if (path === '/') return send(homeHtml());
    if (path === '/series/spy-x-family/') return send(seriesHtml(base));
    if (path === '/movies/') return send(`<html><body><ul class="post-lst"><li id="post-1"><article class="post"><h2 class="entry-title">Movie One</h2><a href="${base}/movies/movie-one/"></a></article></li><li id="post-2"><article class="post"><h2 class="entry-title">Movie Two</h2><a href="${base}/movies/movie-two/"></a></article></li></ul></body></html>`);
    if (path === '/episode/spy-x-family-1x1/') return send(episodeHtml(base));
    if (path === '/embed/ravok') {
      return send(`<html><body><script>function vload(source=null){VPlayer("${VIDEO_ID}",{"title":"Spy x Family"})}</script><script src="${base}/player/assets/scripts.php?v=7"></script></body></html>`);
    }
    if (path === '/player/index.php' && url.searchParams.get('do') === 'getVideo') {
      const body = JSON.stringify({ hls: true, videoSource: `${base}/media/master.m3u8`, ck: 'x' });
      return send(JSON.stringify(body)); // jQuery parses the JSON string again
    }
    if (path === '/wp-content/themes/torofilm/public/plyr/player.php') {
      const entries = JSON.parse(Buffer.from(url.searchParams.get('data') || '', 'base64').toString('utf8'));
      const options = entries.map((e, i) => `<div class="modal-option ${i === 0 ? 'active' : ''}" data-link="${e.link}" data-language="${e.language}">${e.language}</div>`).join('');
      return send(`<html><body><iframe id="videoFrame" src="${entries[0].link}"></iframe><div class="audio-options">${options}</div></body></html>`);
    }
    if (path.startsWith('/embed/abyss/')) return send('<html><body><script>abyssplayer.stream({title:"Spy x Family"})</script></body></html>');
    if (path === '/media/master.m3u8') return send('#EXTM3U\n#EXT-X-VERSION:3\n/media/seg1.ts\n', 'application/vnd.apple.mpegurl');
    if (path === '/media/seg1.ts') return send(Buffer.from([0x47, 0x40, 0x11, 0x10]), 'video/mp2t');
    return send('<h1>404</h1>', 'text/html', 404);
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${upstream.address().port}`;
  ({ startServer } = await import('../src/server.js'));
  ({ TooniboyScraper } = await import('../src/scraper.js'));
  api = await startServer({ host: '127.0.0.1', port: 0 });
  apiBase = `http://127.0.0.1:${api.address().port}`;
});

test.after(async () => {
  await new Promise(resolve => api?.close(resolve));
  await new Promise(resolve => upstream?.close(resolve));
});

const get = path => fetch(apiBase + path);

test('Anime Salt endpoints return catalog data via ?site=', async () => {
  const health = await (await get('/health')).json();
  assert.ok(health.data.sites.some(site => site.id === 'animesalt'));

  const home = await (await get(`/home?site=${encodeURIComponent(base)}`)).json();
  assert.equal(home.success, true);
  assert.equal(home.data.latestSeries.length, 2);
  assert.equal(home.data.latestMovies.length, 1);
  assert.equal(home.data.latestEpisodes.length, 1);

  const search = await (await get(`/search?q=naruto&site=${encodeURIComponent(base)}`)).json();
  assert.equal(search.data.results.length, 2);
  assert.equal(search.data.results[0].title, 'Boruto: Naruto Next Generations');

  const series = await (await get(`/series/spy-x-family?site=${encodeURIComponent(base)}`)).json();
  assert.equal(series.data.title, 'Spy x Family');
  assert.equal(series.data.episodes.length, 2);

  const movies = await (await get(`/movies?site=${encodeURIComponent(base)}`)).json();
  assert.equal(movies.data.items.length, 2);
});

test('Anime Salt episode resolves MyStream HLS and preserves all five Abyss languages', async () => {
  const res = await get(`/episode/spy-x-family-1x1?site=${encodeURIComponent(base)}&resolve=1`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.title, 'Operation Strix');
  assert.equal(body.data.seriesTitle, 'Spy x Family');
  assert.equal(body.data.servers.length, 9); // 6 player servers + 3 Mega downloads
  assert.deepEqual(body.data.servers.slice(0, 6).map(s => s.language),
    ['Default', 'Hindi', 'Tamil', 'Telugu', 'English', 'Japanese']);
  assert.equal(body.stats.resolved, 1);
  assert.equal(body.stats.playable, 6);
  const working = body.data.servers.find(s => s.working);
  assert.match(working.videoUrl, /\/media\/master\.m3u8$/);
  assert.match(working.streamUrl, /\/stream\?url=/);
  assert.equal(working.name, 'MyStream');

  // /stream relays the discovered HLS to the browser with CORS.
  const stream = await fetch(working.streamUrl, { headers: { Range: 'bytes=0-15' } });
  assert.ok(stream.ok || stream.status === 206);
  assert.match(stream.headers.get('content-type') || '', /mpegurl/);

  // /player/embed frames a language feed without truncation.
  const abyss = body.data.servers.find(s => s.name === 'Abyss' && s.language === 'Tamil');
  const embed = await fetch(`${apiBase}/player/embed?url=${encodeURIComponent(abyss.originalUrl)}`);
  assert.equal(embed.status, 200);
});

test('player.php?data= embed endpoint decodes to its first language feed', async () => {
  const data = Buffer.from(JSON.stringify(
    ABYSS_LANGS.map(([language, slug]) => ({ language, link: `${base}/embed/abyss/${slug}` })),
  )).toString('base64');
  const target = `${base}/wp-content/themes/torofilm/public/plyr/player.php?data=${encodeURIComponent(data)}`;
  const result = await (await get(`/embed?url=${encodeURIComponent(target)}&json=1`)).json();
  assert.equal(result.data.iframeSrc, `${base}/embed/abyss/sguZraTLy`);
  assert.equal(result.data.redirectTarget, `${base}/embed/abyss/sguZraTLy`);
});

test('Anime Salt scraper client uses WordPress search path and site root as home', async () => {
  const scraper = new TooniboyScraper({ site: base, cacheTtlMs: 0 });
  const home = await scraper.getHome();
  assert.equal(home.latestSeries.length, 2);
  const search = await scraper.search('naruto');
  assert.equal(search.results.length, 2);
});
