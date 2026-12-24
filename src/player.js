/**
 * Framable universal player pages.
 *
 * Third-party hosts either refuse framing (X-Frame-Options / CSP / Cloudflare),
 * require the tooniboy Referer, show a click-to-play overlay, or serve a
 * download page instead of a video. `/player` renders everything from our own
 * origin: direct media plays in <video> (HLS via hls.js), wrapper pages are
 * recursively proxied through `/player/embed`, and failed servers automatically
 * fail over to the next working one.
 */

import { absolutizeUrl, cleanText } from './html.js';
import { looksLikeMedia } from './embed.js';

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

const MEDIA_IN_HTML_RE = /https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4|webm|m4v)(?=$|[?#"'<>\s])/i;

/** Build a self-contained <video> player for a direct media URL. */
export function videoPlayerHtml({ videoUrl, poster = '', title = 'Tooniboy Player', apiBase = '', referer = '' } = {}) {
  const isHls = /\.m3u8(?:$|[?#])/i.test(videoUrl);
  const proxied = apiBase
    ? `${apiBase}/stream?url=${encodeURIComponent(videoUrl)}${referer ? `&referer=${encodeURIComponent(referer)}` : ''}`
    : videoUrl;
  const safeTitle = escapeHtml(cleanText(title) || 'Tooniboy Player');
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
</script>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${safeTitle}</title>
<style>html,body{margin:0;height:100%;background:#000;color:#fff}#tb-video{width:100%;height:100%;display:block;background:#000}</style>
</head><body><video id="tb-video" controls autoplay playsinline ${safePoster ? `poster="${safePoster}"` : ''}></video>
${isHls ? '' : `<script>document.getElementById('tb-video').src=${JSON.stringify(proxied)};</script>`}
${hls}</body></html>`;
}

/** Turn a remote embed page into a framable, referer-spoofed, click-wall-free page. */
export function embedProxyHtml(html, pageUrl, { apiBase = '' } = {}) {
  const source = String(html ?? '');
  const base = apiBase || '';
  let origin = '';
  try { origin = `${new URL(pageUrl).origin}/`; } catch { /* ignore */ }

  // If the page directly embeds playable media, play it natively.
  const direct = source.match(MEDIA_IN_HTML_RE)?.[0];
  if (direct) {
    const absolute = absolutizeUrl(direct, pageUrl);
    if (absolute) {
      return videoPlayerHtml({ videoUrl: absolute, apiBase: base, referer: pageUrl });
    }
  }

  let out = source
    .replace(/<meta[^>]+http-equiv\s*=\s*["']?(?:content-security-policy|x-frame-options)["']?[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '');
  if (origin) out = out.replace(/<head([^>]*)>/i, `<head$1><base href="${escapeHtml(origin)}">`);

  // Recursively route nested frames through our own origin.
  out = out.replace(/<(iframe|frame|embed)\b([^>]*)>/gi, (tag, name, attrs) => {
    if (/\bX-Frame-Options\b/i.test(attrs)) return tag;
    const srcMatch = attrs.match(/\b(?:src|data-src|data-lazy-src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const raw = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3]) || '';
    const absolute = absolutizeUrl(raw, pageUrl);
    if (!absolute || /^(?:about:|javascript:|data:)/i.test(absolute)) return tag;
    const proxied = `${base}/player/embed?url=${encodeURIComponent(absolute)}`;
    const cleaned = attrs
      .replace(/\b(?:src|data-src|data-lazy-src)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\bsandbox\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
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
        if(/^(?:play|watch|start|▶|►)/i.test(t.trim())){try{b.click();}catch(e){}}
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

/**
 * Multi-server player page with automatic failover and a server selector.
 * `servers` is the array returned by /episode/:slug (resolved).
 */
export function playerHtml({ servers = [], url = '', title = 'Tooniboy Player', poster = '', apiBase = '' } = {}) {
  const list = servers.filter(server => server.working || server.playback === 'iframe' || server.originalUrl);
  const safeTitle = escapeHtml(cleanText(title) || 'Tooniboy Player');
  if (!list.length && url) {
    const embedUrl = `${apiBase}/player/embed?url=${encodeURIComponent(url)}`;
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{width:100%;height:100%;border:0;display:block}</style>
</head><body><iframe src="${escapeHtml(embedUrl)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="no-referrer"></iframe></body></html>`;
  }

  const payload = list.map(server => ({
    name: server.name || `Server ${server.index || 1}`,
    language: server.language || '',
    quality: server.quality || '',
    status: server.status || '',
    working: Boolean(server.working),
    streamUrl: server.streamUrl || (server.videoUrl ? `${apiBase}/stream?url=${encodeURIComponent(server.videoUrl)}&referer=${encodeURIComponent(server.originalUrl)}` : null),
    embedUrl: server.embedUrl || `${apiBase}/player/embed?url=${encodeURIComponent(server.originalUrl)}`,
    originalUrl: server.originalUrl,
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
<div id="wrap"><div id="stage"><video id="video" controls autoplay playsinline ${poster ? `poster="${escapeHtml(poster)}"` : ''}></video><iframe id="frame" style="display:none" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="no-referrer"></iframe></div>
<div id="status">Loading player…</div><div id="bar"></div></div>
<script>
(function(){
  var servers=${JSON.stringify(payload).replace(/</g, '\\u003c')};
  var video=document.getElementById('video'),frame=document.getElementById('frame'),bar=document.getElementById('bar'),status=document.getElementById('status');
  var hls=null,current=-1,stall=null,attempted={};
  function setStatus(msg){status.textContent=msg;}
  function stop(){ if(stall){clearTimeout(stall);stall=null;} if(hls){try{hls.destroy();}catch(e){}hls=null;} video.removeAttribute('src'); video.load(); frame.style.display='none'; frame.removeAttribute('src'); }
  function failOver(reason){
    if(current<0) return;
    attempted[current]=true;
    setStatus('Server '+servers[current].name+' failed ('+reason+'). Trying next…');
    for(var i=current+1;i<servers.length;i++){ if(!attempted[i]){ play(i); return; } }
    for(var j=0;j<current;j++){ if(!attempted[j]){ play(j); return; } }
    setStatus('No working server could be reached from this network.');
  }
  function play(index){
    if(!servers[index]){failOver('no source');return;}
    stop(); current=index;
    var s=servers[index];
    document.querySelectorAll('#bar button').forEach(function(b,i){b.classList.toggle('active',i===index);});
    setStatus('Playing '+s.name+(s.language?' · '+s.language:'')+(s.quality?' · '+s.quality:''));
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
    b.textContent=(i+1)+'. '+s.name+(s.working?' ✓':'');
    b.onclick=function(){attempted={};play(i);};
    bar.appendChild(b);
  });
  if(servers.length) play(0); else setStatus('No servers available for this episode.');
  window.tbPlayServer=play;
})();
</script></body></html>`;
}

export function errorPlayerHtml(message) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Player unavailable</title>
<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#0b0d12;color:#e8eaf0;font:14px system-ui,sans-serif;text-align:center;padding:24px}</style>
</head><body><div><h2>Player unavailable</h2><p>${escapeHtml(message || 'Upstream request failed')}</p></div></body></html>`;
}
