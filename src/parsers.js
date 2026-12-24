/**
 * Site-specific parsers for the tooniboy WordPress anime theme.
 * Every parser tolerates both the classic `.video-options` markup and the
 * newer tabbed/lazy-iframe variations seen on the live site.
 */

import {
  absolutizeUrl, cleanText, extractElements, extractLinks, extractMetadata,
  extractScheduleObj, extractTermLinks, normalizeImage, scrapeMediaList,
  scrapeNamedMediaList, scrapePagination,
} from './html.js';
import { IFRAME_DENY_RE } from './config.js';

const LANGUAGES = [
  ['English', /\b(?:english|eng)\b/i],
  ['Hindi', /\bhindi\b/i],
  ['Japanese', /\b(?:japanese|japaneses|jap)\b/i],
  ['Tamil', /\btamil\b/i],
  ['Telugu', /\btelugu\b/i],
  ['Malayalam', /\b(?:malayalam|malyalam)\b/i],
  ['Spanish', /\bspanish\b/i],
  ['French', /\bfrench\b/i],
  ['German', /\bgerman\b/i],
  ['Korean', /\bkorean\b/i],
  ['Portuguese', /\bportuguese\b/i],
  ['Chinese', /\bchinese\b/i],
  ['Kannada', /\bkannada\b/i],
  ['Bengali', /\bbengali\b/i],
];

export function detectedLanguages(text = '') {
  return LANGUAGES.filter(([, re]) => re.test(String(text))).map(([name]) => name);
}

export function extractRating(text = '') {
  return String(text).match(/(?:TMDB|IMDb)\s*([\d.]+)/i)?.[1]
    ?? String(text).match(/\b([\d.]+)\s*(?:TMDB|IMDb)\b/i)?.[1]
    ?? null;
}

function firstImage(html, base = '') {
  const image = extractElements(html, 'img').find(node => {
    const src = node.attrs['data-lazy-src'] || node.attrs['data-src'] || node.attrs['data-original'] || node.attrs.src;
    return src && !/^data:image\//i.test(src);
  });
  if (!image) return { src: null, alt: '' };
  const raw = image.attrs['data-lazy-src'] || image.attrs['data-src'] || image.attrs['data-original'] || image.attrs.src;
  return { src: normalizeImage(absolutizeUrl(raw, base)), alt: image.attrs.alt || image.attrs.title || '' };
}

function titleFromHtml(html, slug = '') {
  const heading = extractElements(html, ['h1', 'h2'])
    .find(node => /(?:^|\s)entry-title(?:\s|$)/i.test(node.attrs.class || '') || node.tag === 'h1');
  const documentTitle = extractElements(html, 'title')[0]?.text || '';
  const title = cleanText(heading?.text || documentTitle)
    .replace(/\s*[|–—-]\s*(?:tooniboy|toonstream).*$/i, '')
    .trim();
  return title || cleanText(slug.replace(/-\d{1,2}x\d{1,3}$/i, '').replace(/-/g, ' '));
}

function iframeSourceAttrs(element) {
  for (const attr of ['src', 'data-src', 'data-lazy-src', 'data-embed', 'data-original', 'data-url']) {
    if (!element.attrs[attr]) continue;
    const absolute = absolutizeUrl(element.attrs[attr]);
    if (absolute && !IFRAME_DENY_RE.test(absolute) && !/^about:blank$/i.test(absolute)) return absolute;
  }
  return '';
}

/** Parse the theme's home page: rails + weekly schedule + navigation. */
export function parseHome(html, base = '') {
  return {
    baseUrl: base,
    latestEpisodes: scrapeNamedMediaList(html, /^latest\s+episodes?$/i, base),
    latestSeries: scrapeNamedMediaList(html, /^latest\s+series$/i, base),
    latestMovies: scrapeNamedMediaList(html, /^latest\s+movies$/i, base),
    randomSeries: scrapeNamedMediaList(html, /^random\s+series$/i, base),
    randomMovies: scrapeNamedMediaList(html, /^random\s+movies$/i, base),
    schedule: extractScheduleObj(html),
    navigation: extractLinks(extractElements(html, 'nav')[0]?.html || '').map(link => ({
      title: link.title, url: absolutizeUrl(link.href, base) || link.href,
    })).filter(item => item.title),
    media: scrapeMediaList(html, null, base),
  };
}

/** Parse search results (scoped to #aa-movies to ignore random rails). */
export function parseSearch(html, base = '') {
  const scoped = extractElements(html, '*').some(node => node.attrs.id === 'aa-movies')
    ? scrapeMediaList(html, 'aa-movies', base)
    : [];
  return {
    results: scoped.length ? scoped : scrapeMediaList(html, null, base),
    pagination: scrapePagination(html, base),
  };
}

/** Parse episodes from a full page or an AJAX season fragment (bare <li> nodes). */
export function parseEpisodes(html, base = '') {
  const candidates = extractElements(html, 'li')
    .filter(item => /\/episode\//i.test(item.html) && /<img\b/i.test(item.html));
  const unique = new Map();
  for (const item of candidates) {
    const link = extractLinks(item.html, base).find(candidate => /\/episode\//i.test(candidate.href));
    if (!link) continue;
    const prior = unique.get(link.href);
    if (!prior || item.html.length < prior.html.length) unique.set(link.href, { item, link });
  }
  return [...unique.values()]
    .sort((a, b) => a.item.start - b.item.start)
    .map(({ item, link }) => {
      const text = cleanText(item.text);
      const numberMatch = text.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i)
        || link.href.match(/\b(\d{1,2})x(\d{1,3})(?:\/|$)/i);
      const heading = extractElements(item.html, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])[0];
      const timeNode = extractElements(item.html, ['time', 'span'])
        .find(node => node.tag === 'time' || /(?:^|\s)time(?:\s|$)/i.test(node.attrs.class || ''));
      return {
        seasonNumber: numberMatch ? Number(numberMatch[1]) : null,
        episodeNumber: numberMatch ? `${numberMatch[1]}x${numberMatch[2]}` : null,
        title: cleanText(heading?.text || '') || (numberMatch ? `Episode ${numberMatch[2]}` : cleanText(link.title)),
        image: firstImage(item.html, base).src,
        time: timeNode?.text || '',
        url: link.href,
      };
    });
}

export function parseSeasons(html) {
  const seasons = new Map();
  for (const element of extractElements(html, ['a', 'button', 'option', 'li', 'span'])) {
    const attrs = element.attrs || {};
    const marks = `${attrs.class || ''} ${attrs.id || ''}`;
    const label = cleanText(element.text);
    const explicit = attrs['data-season'] || attrs['data-season-number'];
    const labelMatch = label.match(/^season\s*(\d+)\b/i)
      || (element.tag !== 'li' && label.match(/\bseason\s*(\d+)\b/i));
    const number = Number(explicit || labelMatch?.[1]);
    if (!Number.isInteger(number) || number < 1) continue;
    if (element.tag === 'li' && !explicit && !/season|sel-temp/i.test(marks) && !/^season\s*\d+$/i.test(label)) continue;
    if (!explicit && element.tag !== 'li' && !labelMatch) continue;
    if (!seasons.has(number)) {
      seasons.set(number, {
        name: `Season ${number}`,
        seasonNumber: number,
        dataPost: attrs['data-post'] || '',
        ajaxUrl: attrs['data-post'] ? `/series/${attrs['data-post']}/season/${number}` : null,
      });
    }
  }
  return [...seasons.values()].sort((a, b) => a.seasonNumber - b.seasonNumber);
}

/** Parse series detail: metadata, seasons, episode list, pagination. */
export function parseSeries(html, base = '', slug = '') {
  const classes = extractElements(html, ['article', 'body', 'div'])
    .map(node => node.attrs.class || '').join(' ');
  const meta = extractMetadata(classes);
  const poster = firstImage(
    extractElements(html, '*').find(node => /(?:^|\s)(?:post-thumbnail|poster)(?:\s|$)/i.test(node.attrs.class || ''))?.html || html,
    base,
  );
  const backdropNode = extractElements(html, 'img')
    .find(node => /TPostBg|bghd|backdrop/i.test(`${node.attrs.class || ''} ${node.parent?.attrs?.class || ''}`));
  const backdrop = backdropNode
    ? normalizeImage(absolutizeUrl(backdropNode.attrs['data-src'] || backdropNode.attrs.src, base))
    : null;
  const descriptionNode = extractElements(html, ['div', 'p'])
    .find(node => /(?:^|\s)(?:description|entry-content|summary)(?:\s|$)/i.test(node.attrs.class || ''));
  const text = cleanText(html);
  const rating = extractRating(text);
  const infos = text.match(/(?:\d{4})\s+(?:ON AIR|ENDED|UPCOMING)/i)?.[0] || '';
  const seasonCount = text.match(/(\d+)\s+Seasons?\s*-\s*(\d+)\s+Episodes?/i);
  const episodes = parseEpisodes(html, base);

  return {
    slug,
    url: slug ? `${base}/series/${slug}/` : null,
    title: titleFromHtml(html, slug),
    poster: poster.src,
    backdrop,
    description: cleanText(descriptionNode?.innerHtml || ''),
    rating,
    year: infos.match(/\b(\d{4})\b/)?.[1] || meta.year || null,
    status: infos.match(/\b(ON AIR|ENDED|UPCOMING|RETURNING)\b/i)?.[1] || null,
    duration: text.match(/\b(\d+)\s*min\b/i)?.[1] || '',
    seasonsCount: seasonCount ? Number(seasonCount[1]) : null,
    episodesCount: seasonCount ? Number(seasonCount[2]) : episodes.length,
    categories: extractTermLinks(html, 'categories'),
    tags: extractTermLinks(html, 'tags'),
    cast: extractTermLinks(html, 'cast'),
    directors: extractTermLinks(html, 'directors'),
    seasons: parseSeasons(html),
    episodes,
    pagination: scrapePagination(html, base),
    languages: detectedLanguages(text),
    contentType: meta.contentType || 'series',
  };
}

/** Classic `.cyber-modal .links-list .link-row` download mirrors. */
function parseModalDownloads(html, base = '') {
  const rows = extractElements(html, ['div', 'li', 'tr'])
    .filter(node => /(?:^|\s)(?:link-row|download-row)(?:\s|$)/i.test(node.attrs.class || '')
      && /<a\b/i.test(node.html));
  return rows.map(row => {
    const link = extractLinks(row.html, base).find(item => /^download$/i.test(item.title) || item.href);
    if (!link?.href) return null;
    const tags = extractElements(row.html, ['span', 'i', 'em'])
      .filter(node => /(?:^|\s)tag1?(?:\s|$)/i.test(node.attrs.class || ''))
      .map(node => cleanText(node.text))
      .filter(Boolean);
    const nameNode = extractElements(row.html, ['span', 'div'])
      .find(node => /(?:^|\s)server-name(?:\s|$)/i.test(node.attrs.class || ''));
    return {
      name: cleanText(nameNode?.text || '') || cleanText(row.text).replace(/\bdownload\b/gi, '').trim().split(/\s+/)[0] || 'Mirror',
      url: absolutizeUrl(link.href, base),
      languages: tags.flatMap(detectedLanguages),
      quality: tags.find(tag => /\b(?:2160p|1080p|720p|480p|360p|4k|hd|fhd|sd)\b/i.test(tag)) || '',
      type: 'download',
    };
  }).filter(Boolean);
}

/** Loose "01 Ruby Hindi-Eng-Jap 1080p [Download](...)" rows from the live theme. */
function parseDownloadAnchors(html, base = '') {
  const anchors = extractElements(html, 'a', { includeAncestors: true })
    .filter(node => /^download$/i.test(cleanText(node.text)) && node.attrs.href);
  const out = [];
  const seen = new Set();
  for (const anchor of anchors) {
    const absolute = absolutizeUrl(anchor.attrs.href, base);
    if (!absolute || seen.has(absolute)) continue;
    seen.add(absolute);
    const container = anchor.ancestors.find(ancestor =>
      ['li', 'div', 'tr', 'article'].includes(ancestor.tag)
      && (ancestor.text.match(/\bdownload\b/gi) || []).length === 1
      && ancestor.text.length < 500 && ancestor.text.length > anchor.text.length
    );
    const label = cleanText(container?.text || '').replace(/\bdownload\b/gi, ' ').trim();
    const words = label.match(/[A-Za-z][A-Za-z0-9._'+-]*/g) || [];
    const ignore = /^(?:server|sever|download|multi|audio|sub|dub|hindi|english|eng|japanese|jap|tamil|telugu|malayalam|2160p|1080p|720p|480p|360p|4k|uhd|fhd|hd|sd)$/i;
    const name = words.find(word => !ignore.test(word) && !/^\d+$/.test(word)) || 'Mirror';
    out.push({
      name,
      url: absolute,
      languages: detectedLanguages(label),
      quality: label.match(/\b(2160p|1080p|720p|480p|360p|4k|8k|uhd|fhd|hd|sd)\b/i)?.[1] || '',
      type: 'download',
    });
  }
  return out;
}

/** Extract iframe players along with language and server-tab labels. */
export function parsePlayerServers(html, base = '') {
  const iframes = extractElements(html, 'iframe', { includeAncestors: true });
  const iframeByPane = new Map();
  const orderedIframes = [];
  for (const iframe of iframes) {
    const src = iframeSourceAttrs(iframe);
    if (!src) continue;
    const pane = iframe.ancestors.find(ancestor => /(?:^|[#\s_-])options?-(\d+)/i.test(ancestor.attrs.id || ''));
    const key = pane?.attrs.id?.match(/options?-(\d+)/i)?.[1] || null;
    const entry = {
      src,
      paneId: pane?.attrs.id || null,
      name: cleanText(iframe.attrs.title || iframe.attrs['data-server'] || iframe.attrs['data-name'] || ''),
      isActive: /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(`${iframe.attrs.class || ''} ${pane?.attrs.class || ''}`),
    };
    orderedIframes.push(entry);
    if (key) iframeByPane.set(key, entry);
  }

  const servers = [];
  const seen = new Set();

  // Layout 1: language blocks (.video-options .lrt) + per-language server tabs.
  const languageBlocks = extractElements(html, ['div', 'section', 'ul'])
    .filter(node => /(?:^|\s)(?:lrt|language-block|lang-opt)(?:\s|$)/i.test(node.attrs.class || '')
      && /\/episode\/|options?-\d+|<iframe\b/i.test(node.html));
  const languageBlocksWithIframes = languageBlocks.filter(block => /<iframe\b/i.test(block.html));
  const activeBlocks = languageBlocksWithIframes.length ? languageBlocksWithIframes : languageBlocks;

  for (const block of activeBlocks) {
    const blockId = block.attrs.id || '';
    const language = cleanText(
      extractElements(html, ['a', 'span', 'button', 'div', 'li'])
        .find(node => node.attrs.tab === blockId)?.text || ''
    ) || 'Default';
    const tabAnchors = extractElements(block.html, 'a')
      .filter(anchor => /#options?-\d+/i.test(anchor.attrs.href || ''));
    for (const anchor of tabAnchors) {
      const key = anchor.attrs.href.match(/options?-(\d+)/i)?.[1];
      const iframe = iframeByPane.get(key);
      if (!iframe || seen.has(iframe.src)) continue;
      seen.add(iframe.src);
      const label = cleanText(anchor.text);
      servers.push({
        name: cleanText(extractElements(anchor.html, ['span', 'b', 'strong', 'div'])
          .find(node => /(?:^|\s)(?:server|sever)(?:\s|$)/i.test(node.attrs.class || ''))?.text || '')
          || label.replace(/(?:server|sever)\s*\d+/i, '').trim()
          || iframe.name
          || hostLabel(iframe.src),
        language,
        languages: detectedLanguages(`${language} ${label}`),
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(anchor.attrs.class || '') || iframe.isActive,
        originalUrl: iframe.src,
        type: 'embed',
      });
    }
  }

  // Layout 2: flat `ul.aa-tbs.aa-tbs-video` anchors (optionally with `tab="lnN"` switchers).
  if (!servers.length) {
    const tabList = extractElements(html, 'ul')
      .find(node => /(?:^|\s)aa-tbs-video(?:\s|$)/i.test(node.attrs.class || ''));
    const anchors = extractElements(tabList?.html || '', 'a')
      .filter(anchor => /#options?-\d+/i.test(anchor.attrs.href || ''));
    for (const anchor of anchors) {
      const key = anchor.attrs.href.match(/options?-(\d+)/i)?.[1];
      const iframe = iframeByPane.get(key);
      if (!iframe || seen.has(iframe.src)) continue;
      seen.add(iframe.src);
      const label = cleanText(anchor.text);
      servers.push({
        name: label.replace(/(?:server|sever)\s*\d+/i, '').trim() || iframe.name || hostLabel(iframe.src),
        language: 'Default',
        languages: detectedLanguages(label),
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(anchor.attrs.class || ''),
        originalUrl: iframe.src,
        type: 'embed',
      });
    }
  }

  // Layout 3: no switcher list at all — expose every player iframe.
  if (!servers.length) {
    const switchers = extractElements(html, ['a', 'span', 'button'])
      .filter(node => node.attrs.tab && /^ln\d+$/i.test(node.attrs.tab));
    for (const [index, iframe] of orderedIframes.entries()) {
      if (seen.has(iframe.src)) continue;
      seen.add(iframe.src);
      const tab = switchers[index];
      const label = cleanText(tab?.text || '') || iframe.name || hostLabel(iframe.src);
      servers.push({
        name: label.replace(/(?:server|sever)\s*\d+/i, '').trim() || hostLabel(iframe.src),
        language: 'Default',
        languages: detectedLanguages(label),
        number: servers.length + 1,
        paneId: iframe.paneId,
        isActive: tab ? /(?:^|\s)(?:on|active|current)(?:\s|$)/i.test(tab.attrs.class || '') : index === 0,
        originalUrl: iframe.src,
        type: 'embed',
      });
    }
  }

  // Some themes swap a single player via JS: pair spare iframes with tabbed rows.
  if (servers.length) {
    const spare = orderedIframes.map(entry => entry.src).filter(src => !seen.has(src));
    let cursor = 0;
    for (const server of servers) {
      if (spare[cursor]) { server.originalUrl = spare[cursor++]; seen.add(server.originalUrl); }
    }
  }
  return servers;
}

function hostLabel(url) {
  try {
    const parts = new URL(url).hostname.replace(/^www\./, '').split('.');
    const label = parts.length > 1 ? parts[parts.length - 2] : parts[0];
    return label ? label.charAt(0).toUpperCase() + label.slice(1) : 'Player';
  } catch {
    return 'Player';
  }
}

/** Parse a full episode page. */
export function parseEpisode(html, base = '', slug = '') {
  const poster = firstImage(
    extractElements(html, '*').find(node => /(?:^|\s)post-thumbnail(?:\s|$)/i.test(node.attrs.class || ''))?.html || html,
    base,
  );
  const descriptionNode = extractElements(html, ['div', 'p'])
    .find(node => /(?:^|\s)(?:description|entry-content|summary)(?:\s|$)/i.test(node.attrs.class || ''));
  const title = titleFromHtml(html, slug);
  const seasonEpisode = title.match(/\b(\d{1,2})\s*x\s*(\d{1,3})\b/i)
    || slug.match(/\b(\d{1,2})x(\d{1,3})(?:\/|$)/i);
  const navBlock = extractElements(html, '*')
    .find(node => /(?:^|\s)epsdsnv(?:\s|$)/i.test(node.attrs.class || ''))?.html || '';
  const navLinks = extractLinks(navBlock, base);
  const episodes = parseEpisodes(html, base);
  const currentIndex = episodes.findIndex(item => item.url === `${base}/episode/${slug}/` || item.url.includes(slug));

  const servers = parsePlayerServers(html, base);
  const downloads = [...parseModalDownloads(html, base), ...parseDownloadAnchors(html, base)]
    .filter((item, index, list) => list.findIndex(other => other.url === item.url) === index);

  const text = cleanText(html);
  return {
    slug,
    url: slug ? `${base}/episode/${slug}/` : null,
    title,
    seriesTitle: title.replace(/\s*\d{1,2}\s*x\s*\d{1,3}\s*$/i, '').trim(),
    seasonNumber: seasonEpisode ? Number(seasonEpisode[1]) : null,
    episodeNumber: seasonEpisode ? Number(seasonEpisode[2]) : null,
    image: poster.src,
    imageAlt: poster.alt,
    description: cleanText(descriptionNode?.innerHtml || ''),
    rating: extractRating(text),
    categories: extractTermLinks(html, 'categories'),
    cast: extractTermLinks(html, 'cast'),
    tags: extractTermLinks(html, 'tags'),
    languages: detectedLanguages(text),
    servers,
    downloads,
    navigation: {
      previousEpisode: navLinks.find(link => /previous/i.test(link.title))?.href
        || episodes[currentIndex - 1]?.url || null,
      nextEpisode: navLinks.find(link => /next/i.test(link.title))?.href
        || episodes[currentIndex + 1]?.url || null,
      seriesPage: navLinks.find(link => /\/series\//i.test(link.href))?.href || null,
    },
    episodes,
  };
}

/** Parse listing pages (catalog, category, letter, cast, movies). */
export function parseListing(html, base = '', { widgetId = null } = {}) {
  return {
    items: scrapeMediaList(html, widgetId, base),
    pagination: scrapePagination(html, base),
    title: extractElements(html, ['h1', 'h2'])
      .find(node => /(?:^|\s)(?:entry-title|page-title|category-title)(?:\s|$)/i.test(node.attrs.class || ''))?.text
      || extractElements(html, 'title')[0]?.text || '',
  };
}
