/* TooniBoy-Api GitHub Pages test console. All snapshot data comes from relative ./data/*.json */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = s => String(s ?? '').replace(/^https?:\/\//, '').slice(0, 90);

let status = null, episode = null, home = null, series = null;
let hls = null, failoverIndex = -1, tried = new Set(), stall = null;

async function loadJson(path) {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

function renderStatus() {
  const overall = $('overall');
  const meta = $('meta');
  if (!status) {
    overall.textContent = 'no snapshot yet';
    overall.className = 'pill bad';
    meta.textContent = 'Waiting for first workflow run';
    return;
  }
  const ok = status.ok === true;
  overall.textContent = ok ? 'ALL CHECKS PASSED' : 'SOME CHECKS FAILED';
  overall.className = `pill ${ok ? '' : 'bad'}`;
  meta.innerHTML = `Upstream: <b>${esc(status.upstream || '?')}</b><br>Generated: ${esc(new Date(status.generatedAt).toLocaleString())} · Node ${esc(status.node || '')}`;
  $('snapshotTime').textContent = `snapshot ${new Date(status.generatedAt).toLocaleString()}`;

  const checks = Object.entries(status.checks || {});
  const details = check => Object.entries(check)
    .filter(([k, v]) => !['ok', 'status'].includes(k) && v !== null && v !== undefined && v !== false)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
    .join(' · ') || `HTTP ${check.status ?? 'n/a'}`;

  $('checks').innerHTML = checks.map(([name, check]) => `
    <div class="check">
      <div class="name">${esc(name)}<span class="dot ${check.ok ? '' : 'bad'}"></span></div>
      <div class="detail">HTTP ${esc(check.status ?? 'n/a')} · ${esc(details(check))}</div>
    </div>`).join('') + (status.errors?.length
      ? `<div class="check"><div class="name">errors<span class="dot bad"></span></div><div class="detail">${esc(status.errors.join(' | '))}</div></div>`
      : '');
}

function renderEpisode() {
  const servers = (episode?.servers || []).filter(s => s.working || s.status === 'resolved');
  const select = $('serverSelect');
  select.disabled = !servers.length;
  $('playBtn').disabled = !servers.length;
  if (!servers.length) {
    select.innerHTML = '<option>No resolved servers in snapshot</option>';
    $('serverList').innerHTML = '<div class="hint">No playable servers were resolved in the latest snapshot. Re-run the workflow or test your own API instance above.</div>';
    return;
  }
  $('stage').innerHTML = `<div class="stage-msg">${esc(episode.title || 'Episode')} · ${servers.length} resolved player(s). Press Play.</div>`;
  select.innerHTML = servers.map((s, i) => `<option value="${i}">${i + 1}. ${esc(s.name)} · ${esc(s.language || '')} ${esc(s.quality || '')}</option>`).join('');
  $('serverList').innerHTML = servers.map((s, i) => `
    <div class="server">
      <span class="title">${i + 1}. ${esc(s.name)}</span>
      <span class="badge ${s.status === 'resolved' ? 'resolved' : 'other'}">${esc(s.status)}</span>
      <span class="sub">${esc([s.language, s.quality, s.via].filter(Boolean).join(' · '))}</span>
      <span class="sub">${esc(short(s.videoUrl || s.originalUrl))}</span>
      <span class="spacer"></span>
      <button data-play="${i}">Play</button>
      <button data-copy="${esc(s.videoUrl || s.originalUrl || '')}">Copy URL</button>
      ${s.embedUrl ? `<a href="${esc(s.embedUrl)}" target="_blank" rel="noopener"><button>Embed</button></a>` : ''}
    </div>`).join('');

  $('serverList').querySelectorAll('[data-play]').forEach(btn => {
    btn.onclick = () => { $('serverSelect').value = btn.dataset.play; playSelected(); };
  });
  $('serverList').querySelectorAll('[data-copy]').forEach(btn => {
    btn.onclick = () => navigator.clipboard?.writeText(btn.dataset.copy);
  });
}

function stopPlayback() {
  if (stall) { clearTimeout(stall); stall = null; }
  if (hls) { try { hls.destroy(); } catch {} hls = null; }
  $('stage').innerHTML = '';
}

function failOver(reason) {
  const servers = (episode?.servers || []).filter(s => s.status === 'resolved');
  if (failoverIndex >= 0) tried.add(failoverIndex);
  const msg = `Player ${failoverIndex + 1} could not play from this static page (${reason}).`;
  for (let i = 0; i < servers.length; i++) {
    if (!tried.has(i)) { playServer(i, msg); return; }
  }
  $('stage').innerHTML = `<div class="stage-msg">${esc(msg)} All snapshot servers exhausted. Run the API's <code>/player?slug=…</code> for proxied playback.</div>`;
}

function playServer(index, note = '') {
  const servers = (episode?.servers || []).filter(s => s.status === 'resolved');
  const s = servers[index];
  if (!s) { failOver('no source'); return; }
  stopPlayback();
  failoverIndex = index;
  const video = document.createElement('video');
  video.controls = true; video.autoplay = true; video.playsInline = true;
  $('stage').appendChild(video);
  $('stage').insertAdjacentHTML('afterbegin', `<div class="stage-msg">${esc(note)} Loading ${esc(s.name)}…</div>`);

  const url = s.videoUrl || s.streamUrl;
  if (!url) { failOver('no direct media'); return; }
  const isHls = /\.m3u8(?:$|[?#])/i.test(url);
  if (isHls && window.Hls && Hls.isSupported()) {
    hls = new Hls();
    hls.loadSource(url);
    hls.attachMedia(video);
    hls.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) failOver('HLS error'); });
  } else {
    video.src = url;
  }
  video.onerror = () => failOver('media error');
  video.onloadeddata = () => { if (stall) { clearTimeout(stall); stall = null; } $('stage').querySelector('.stage-msg')?.remove(); };
  video.play?.().catch(() => {});
  stall = setTimeout(() => { if (video.readyState < 2) failOver('timeout'); }, 14000);
}

function playSelected() { tried = new Set(); playServer(Number($('serverSelect').value)); }

function renderHome() {
  const rails = [
    ['Latest Episodes', home?.latestEpisodes || []],
    ['Latest Series', home?.latestSeries || []],
    ['Latest Movies', home?.latestMovies || []],
  ];
  if (!rails.some(([, items]) => items.length) && (home?.media || []).length) {
    rails.push(['Catalogue', home.media]);
  }
  $('homeRails').innerHTML = rails.map(([title, items]) => `
    <h3>${esc(title)} <span class="pill muted">${items.length}</span></h3>
    <div class="list">${items.slice(0, 12).map(item => `
      <div class="item">
        ${item.image ? `<img src="${esc(item.image)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ''}
        <div><div class="t">${esc(item.title)}</div><div class="m">${esc(item.rating ? `★ ${item.rating} · ` : '')}${esc(item.year || '')}</div>
        <div class="m">${esc(short(item.url))}</div></div>
      </div>`).join('') || '<div class="hint">Empty in snapshot</div>'}
    </div>`).join('');
}

function renderSeries() {
  if (!series) { $('seriesInfo').innerHTML = '<div class="hint">No series snapshot available.</div>'; return; }
  $('seriesInfo').innerHTML = `<h3>${esc(series.title)}</h3>
    <p class="hint">${esc(series.description || '').slice(0, 400)} · ${esc(series.rating ? `★ ${series.rating}` : '')} · ${esc(series.seasonsCount || '')} seasons · ${esc(series.episodesCount || series.episodes?.length || 0)} episodes</p>`;
  $('seriesEpisodes').innerHTML = `<div class="list">${(series.episodes || []).slice(0, 24).map(ep => `
    <div class="item">
      ${ep.image ? `<img src="${esc(ep.image)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ''}
      <div><div class="t">${esc(ep.title)}</div><div class="m">${esc(ep.episodeNumber || '')}</div>
      <div class="m">${esc(short(ep.url))}</div></div>
    </div>`).join('')}</div>`;
}

async function sendRequest(path = $('customPath').value.trim()) {
  const base = $('apiBase').value.trim().replace(/\/+$/, '');
  const out = $('apiOutput');
  if (!base) {
    out.textContent = 'Enter your deployed API base URL first (for example the URL of your Render/Railway/VPS deployment). GitHub Pages itself is static and cannot run the Node API.';
    return;
  }
  if (!/^https?:\/\//i.test(base)) { out.textContent = 'API base URL must start with https:// or http://'; return; }
  out.textContent = 'Loading…';
  try {
    const res = await fetch(base + (path.startsWith('/') ? path : '/' + path), { signal: AbortSignal.timeout(60_000) });
    const text = await res.text();
    try { out.textContent = `HTTP ${res.status}\n` + JSON.stringify(JSON.parse(text), null, 2); }
    catch { out.textContent = `HTTP ${res.status}\n${text.slice(0, 4000)}`; }
  } catch (err) {
    out.textContent = `Request failed: ${err.message}. Check that your API is reachable and sends CORS headers (this API does).`;
  }
}

async function main() {
  // When the console is served from the API deployment itself (e.g. Vercel),
  // pre-fill the live API tester with the current origin.
  if (!$('apiBase').value && /^https?:/i.test(location.protocol)
      && !/github\.io$/i.test(location.hostname)) {
    $('apiBase').value = location.origin;
  }
  $('testBtn').onclick = () => sendRequest();
  $('customPath').addEventListener('keydown', e => { if (e.key === 'Enter') sendRequest(); });
  $('quickRoutes').querySelectorAll('[data-route]').forEach(btn => {
    btn.onclick = () => { $('customPath').value = btn.dataset.route; sendRequest(btn.dataset.route); };
  });
  $('playBtn').onclick = playSelected;
  $('tabs').querySelectorAll('[data-tab]').forEach(btn => {
    btn.onclick = () => {
      $('tabs').querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
      $('panel-' + btn.dataset.tab).classList.remove('hidden');
    };
  });

  const [s, e, h, se] = await Promise.all([
    loadJson('./data/status.json'), loadJson('./data/episode.json'),
    loadJson('./data/home.json'), loadJson('./data/series.json'),
  ]);
  status = s; episode = e; home = h; series = se;
  renderStatus(); renderEpisode(); renderHome(); renderSeries();
}
main();
