/**
 * Dependency-free HTML parsing helpers tuned for the tooniboy WordPress theme.
 * The parser is deliberately tolerant of unclosed tags, scrambled attribute
 * order, entity-encoded URLs and script payloads containing '<'.
 */

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
]);

const ENTITY_MAP = {
  amp: '&', apos: "'", gt: '>', lt: '<', quot: '"', nbsp: '\u00a0',
  copy: '\u00a9', reg: '\u00ae', ndash: '\u2013', mdash: '\u2014',
  lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d',
  hellip: '\u2026', bull: '\u2022', trade: '\u2122',
};

export function decodeHtml(value = '') {
  return String(value).replace(/&(#x[\da-f]+|#\d+|[a-z][\da-z]+);?/gi, (entity, code) => {
    if (code[0] === '#') {
      const hex = code[1]?.toLowerCase() === 'x';
      const number = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(number) || number < 0 || number > 0x10ffff) return entity;
      try { return String.fromCodePoint(number); } catch { return entity; }
    }
    return ENTITY_MAP[code.toLowerCase()] ?? entity;
  });
}

export function cleanText(value = '') {
  return decodeHtml(String(value ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
  ).replace(/[\u00a0\s]+/g, ' ').trim();
}

/**
 * Clean and absolutise a URL scraped out of markup or JavaScript.
 * Fixes HTML entities, JS escapes, protocol-relative and relative paths.
 * Returns '' for empty/unusable values (javascript:, data:, #anchors).
 */
export function absolutizeUrl(raw, base = '') {
  const value = String(raw ?? '').trim()
    .replace(/\\+u0026/gi, '&')
    .replace(/\\+\//g, '/')
    .replace(/&#x26;|&#0*38;/gi, '&')
    .replace(/&#x3D;|&#0*61;/gi, '=')
    .replace(/&amp;/gi, '&');
  if (!value || value.startsWith('#') || /^(?:javascript|data|mailto|about|blob|tel):/i.test(value)) return '';
  try {
    return new URL(value, base || undefined).toString();
  } catch {
    return '';
  }
}

export function normalizeImage(url) {
  if (!url) return null;
  const value = String(url).trim();
  const absolute = value.startsWith('//') ? `https:${value}` : value;
  return absolute.replace(/([^:])\/{2,}/g, '$1/').replace(/\/w\d+\//g, '/w500/');
}

function parseAttributes(openTag) {
  const attrs = Object.create(null);
  const body = openTag.replace(/^<\s*\/?\s*[a-z][\w:-]*/i, '').replace(/\/?>\s*$/, '');
  const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let match;
  while ((match = attrRe.exec(body)) !== null) {
    const value = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
    const key = match[1].toLowerCase();
    // Tolerate unquoted attribute boundaries inside href (Anime Salt Mega rows).
    attrs[key] = key === 'href' ? value.replace(/\s+[a-z][\w-]*\s*=\s*$/i, '').trim() : value;
  }
  return attrs;
}

export function parseHtml(html) {
  const source = String(html ?? '');
  const root = {
    tag: '#root', attrs: Object.create(null), parent: null, children: [],
    start: 0, openEnd: 0, closeStart: source.length, end: source.length,
  };
  const stack = [root];
  const tagRe = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-z][^>]*>/gi;
  let match;

  while ((match = tagRe.exec(source)) !== null) {
    const token = match[0];
    if (token.startsWith('<!--') || /^<!/i.test(token)) continue;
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
      end: tagRe.lastIndex,
    };
    node.parent.children.push(node);

    if (tag === 'script' || tag === 'style') {
      const closingRe = new RegExp(`<\\/${tag}\\s*>`, 'ig');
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

export function descendants(node) {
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

export function findNodeById(root, id) {
  return descendants(root).find(node => node.attrs.id === id) ?? null;
}

export function findNodeByClass(root, pattern) {
  return descendants(root).find(node => pattern.test(`${node.attrs.class || ''} ${node.attrs.id || ''}`)) ?? null;
}

export function extractElements(html, tags = null, options = {}) {
  const source = String(html ?? '');
  const root = parseHtml(source);
  const wanted = !tags || tags === '*' ? null
    : new Set((Array.isArray(tags) ? tags : [tags]).map(t => String(t).toLowerCase()));
  return descendants(root)
    .filter(node => !wanted || wanted.has(node.tag))
    .map(node => {
      const ancestors = [];
      if (options.includeAncestors) {
        let parent = node.parent;
        while (parent && parent !== root) {
          ancestors.push({
            tag: parent.tag,
            attrs: { ...parent.attrs },
            text: cleanText(source.slice(parent.start, parent.end)),
            html: source.slice(parent.start, parent.end),
            innerHtml: source.slice(parent.openEnd, parent.closeStart),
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
        ancestors,
      };
    });
}

export function extractLinks(html, base = '') {
  const links = [];
  for (const match of String(html ?? '').matchAll(/<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi)) {
    const openEnd = match[0].indexOf('>') + 1;
    const attrs = parseAttributes(match[0].slice(0, openEnd));
    // Some themes leave an unquoted attribute boundary inside href
    // (e.g. `...?trid=11470 class="btn"`); drop the trailing stray key.
    const href = attrs.href
      ? decodeHtml(attrs.href).replace(/\s+[a-z][\w-]*\s*=\s*$/i, '').trim()
      : '';
    const title = cleanText(match[1]) || attrs.title || attrs['aria-label'] || '';
    if (!href || /^\s*(?:#|javascript:)/i.test(href)) continue;
    links.push({
      href: base ? absolutizeUrl(href, base) : href,
      title: title.trim(),
      className: attrs.class || '',
      id: attrs.id || '',
    });
  }
  return links;
}

export function extractTermLinks(html, kind) {
  const pattern = kind === 'categories'
    ? /(?:^|\s)(?:genres?|categories?|category-list|terms)(?:\s|$)/i
    : kind === 'tags'
      ? /(?:^|\s)(?:tags?|tag-list)(?:\s|$)/i
      : kind === 'directors'
        ? /(?:^|\s)(?:directors?|director-list)(?:\s|$)/i
        : /(?:^|\s)(?:cast|cast-lst|loadactor|actors?)(?:\s|$)/i;
  const candidates = extractElements(html, ['span', 'div', 'ul', 'li', 'p', 'section'])
    .filter(element => pattern.test(`${element.attrs.class || ''} ${element.attrs.id || ''}`))
    .map(element => extractLinks(element.innerHtml).filter(link => link.title))
    .filter(links => links.length)
    .sort((a, b) => a.length - b.length);
  const seen = new Set();
  return (candidates[0] ?? [])
    .map(link => ({ name: cleanText(link.title).replace(/\s+/g, ' ').trim(), url: link.href }))
    .filter(link => link.name && !/^[\s,·|.&-]+$/.test(link.name))
    .filter(link => !seen.has(link.name) && (seen.add(link.name), true));
}

/** Extract WordPress post classes (contentType, year, categories, tags, cast). */
export function extractMetadata(classList = '') {
  const classes = String(classList);
  const pick = re => [...classes.matchAll(re)].map(m => m[1].replace(/[-_]/g, ' '));
  const contentType =
    /(?:^|\s)type-series(?:\s|$)/i.test(classes) ? 'series' :
    /(?:^|\s)type-movies?(?:\s|$)/i.test(classes) ? 'movie' :
    /(?:^|\s)type-episodes?(?:\s|$)/i.test(classes) ? 'episode' :
    /(?:^|\s)type-post(?:\s|$)/i.test(classes) ? 'post' : null;
  const year = classes.match(/(?:^|\s)annee-(\d+)(?:\s|$)/i);
  return {
    contentType,
    year: year?.[1] ?? null,
    categories: pick(/(?:^|\s)categ-([^\s]+)/gi),
    tags: pick(/(?:^|\s)tag-([^\s]+)/gi),
    cast: pick(/(?:^|\s)actor-([^\s]+)/gi),
    directors: pick(/(?:^|\s)director-([^\s]+)/gi),
    countries: pick(/(?:^|\s)country-([^\s]+)/gi),
  };
}

/** Parse a single theme media card (article.post-lst / div.post-lst / etc.). */
export function parseMediaItem(html, base = '') {
  const article = extractElements(html, 'article')[0]
    ?? extractElements(html, ['div', 'li']).find(node =>
      /(?:^|\s)(?:post-lst|post|card|item)(?:\s|$)/i.test(node.attrs.class || '') && /<a\b/i.test(node.html)
    );
  const id = article?.attrs.id || extractElements(html, ['article', 'div', 'li'])
    .map(node => node.attrs.id).find(value => /^post-\d+$/.test(value || '')) || '';
  const classes = [
    extractElements(html, 'article')[0]?.attrs.class || '',
    ...extractElements(html, ['div', 'li']).map(node => node.attrs.class || ''),
  ].join(' ');
  const meta = extractMetadata(classes);
  const links = extractLinks(html, base || undefined);
  const link = links.find(item => /\/(?:series|movies|episode)\//i.test(item.href)) || links[0];
  if (!link) return null;

  const imageNode = extractElements(html, 'img').find(node => {
    const src = node.attrs['data-lazy-src'] || node.attrs['data-src'] || node.attrs['data-original'] || node.attrs.src;
    return src && !/^data:image\//i.test(src);
  });
  const imageSrc = imageNode && (imageNode.attrs['data-lazy-src'] || imageNode.attrs['data-src']
    || imageNode.attrs['data-original'] || imageNode.attrs.src);
  const rating = cleanText(html).match(/(?:TMDB|IMDb)\s*([\d.]+)/i)?.[1]
    ?? cleanText(html).match(/\b([\d.]+)\s*(?:TMDB|IMDb)\b/i)?.[1] ?? null;
  const url = link.href.startsWith('/') && base ? absolutizeUrl(link.href, base) : link.href;

  const headingTitle = cleanText(extractElements(html, ['h1', 'h2', 'h3', 'h4'])[0]?.text || '');
  const altTitle = cleanText(imageNode?.attrs.alt || '').replace(/^image\s+/i, '');
  return {
    id: id || link.href.replace(/\/+$/, '').split('/').pop() || null,
    title: cleanText(link.title) || headingTitle || altTitle || '',
    image: normalizeImage(imageSrc ? absolutizeUrl(imageSrc, base) : null),
    imageAlt: imageNode?.attrs.alt || '',
    rating,
    url,
    categories: meta.categories,
    tags: meta.tags,
    cast: meta.cast.slice(0, 10),
    directors: meta.directors,
    countries: meta.countries,
    year: meta.year,
    contentType: meta.contentType,
  };
}

function scoreGroup(nodes, root) {
  let score = nodes.length * 10;
  for (const node of nodes) {
    let ancestor = node.parent;
    while (ancestor && ancestor !== root && ancestor.tag !== '#root') {
      const marks = `${ancestor.attrs.class || ''} ${ancestor.attrs.id || ''}`;
      if (ancestor.tag === 'aside' || /(?:sidebar|random|related|footer)/i.test(marks)) score -= 30;
      if (ancestor.tag === 'main' || /(?:post-lst|results|catalog|grid|latest|content)/i.test(marks)) score += 20;
      ancestor = ancestor.parent;
    }
  }
  return score;
}

function mediaCardNodes(root, source) {
  return descendants(root).filter(node =>
    node.tag === 'article' &&
    /(?:^|\s)(?:post-lst|post|card|item)(?:\s|$)/i.test(node.attrs.class || '') &&
    /<a\b/i.test(source.slice(node.openEnd, node.closeStart))
  );
}

function bestMediaGroup(root, source) {
  const cards = mediaCardNodes(root, source);
  if (cards.length < 2) return cards;
  const byList = new Map();
  for (const card of cards) {
    let ancestor = card.parent;
    while (ancestor && ancestor !== root && ancestor.tag !== 'ul') ancestor = ancestor.parent;
    if (ancestor?.tag === 'ul') {
      if (!byList.has(ancestor)) byList.set(ancestor, []);
      byList.get(ancestor).push(card);
    }
  }
  if (byList.size) {
    return [...byList.values()].sort((a, b) => scoreGroup(b, root) - scoreGroup(a, root))[0];
  }
  const byParent = new Map();
  for (const card of cards) {
    if (!byParent.has(card.parent)) byParent.set(card.parent, []);
    byParent.get(card.parent).push(card);
  }
  return [...byParent.values()].sort((a, b) => scoreGroup(b, root) - scoreGroup(a, root))[0] ?? cards;
}

export function scrapeMediaList(html, containerId = null, base = '') {
  const root = parseHtml(html);
  const scope = containerId ? findNodeById(root, containerId) : root;
  if (!scope) return [];
  const nodes = bestMediaGroup(scope, html);
  const items = [];
  const seen = new Set();
  for (const node of nodes) {
    const item = parseMediaItem(html.slice(node.start, node.end), base);
    const key = item?.url || `${item?.title}|${item?.image}`;
    if (!item?.title || !item.url || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return items;
}

/** Torofilm "Most-Watched" chart cards (`.chart-item`). */
export function scrapeChartItems(html, base = '') {
  const nodes = extractElements(html, ['div', 'li'])
    .filter(node => /(?:^|\s)chart-item(?:\s|$)/i.test(node.attrs.class || '') && /<a\b/i.test(node.html));
  const items = [];
  const seen = new Set();
  for (const node of nodes) {
    const link = extractLinks(node.html, base).find(item => /\/(?:series|movies|episode)\//i.test(item.href));
    const titleNode = extractElements(node.html, ['div', 'h2', 'h3', 'h4'])
      .find(child => /(?:^|\s)chart-title(?:\s|$)/i.test(child.attrs.class || ''));
    const imageNode = extractElements(node.html, 'img').find(child => {
      const src = child.attrs['data-src'] || child.attrs['data-lazy-src'] || child.attrs.src;
      return src && !/^data:image\//i.test(src);
    });
    const title = cleanText(titleNode?.text || link?.title || '')
      || cleanText(imageNode?.attrs.alt || '').replace(/^image\s+/i, '');
    const url = link ? (link.href.startsWith('/') && base ? absolutizeUrl(link.href, base) : link.href) : null;
    if (!title || !url || seen.has(url)) continue;
    seen.add(url);
    const rawImage = imageNode && (imageNode.attrs['data-src'] || imageNode.attrs['data-lazy-src'] || imageNode.attrs.src);
    items.push({
      id: url.replace(/\/+$/, '').split('/').pop() || null,
      title,
      image: normalizeImage(rawImage ? absolutizeUrl(rawImage, base) : null),
      imageAlt: imageNode?.attrs.alt || '',
      rating: null,
      url,
      categories: [], tags: [], cast: [], directors: [], countries: [],
      year: null, contentType: /\/movies\//i.test(url) ? 'movie' : 'series',
    });
  }
  return items;
}

/** Torofilm Swiper slides (`.swiper-slide` wrapping `<article class="post">`). */
export function scrapeSlideArticles(html, base = '') {
  const slides = extractElements(html, '*')
    .filter(node => /(?:^|\s)swiper-slide(?:\s|$)/i.test(node.attrs.class || '') && /<article\b/i.test(node.html));
  const items = [];
  const seen = new Set();
  for (const slide of slides) {
    const article = extractElements(slide.html, 'article')[0];
    const item = parseMediaItem(article?.html || slide.html, base);
    if (!item?.title || !item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    items.push(item);
  }
  return items;
}

export function scrapeNamedMediaList(html, headingPattern, base = '') {
  const root = parseHtml(html);
  const headings = descendants(root).filter(node => /^h[1-6]$/.test(node.tag));
  const match = headings.find(node => {
    const text = cleanText(html.slice(node.start, node.end)).toLowerCase();
    return headingPattern instanceof RegExp ? headingPattern.test(text) : text.includes(String(headingPattern).toLowerCase());
  });
  if (!match) return [];
  const sectionHeading = /^(?:latest\s+episodes?|latest\s+series|latest\s+movies|random\s+series|random\s+movies)$/i;
  const next = headings.find(node => {
    if (node.start <= match.end) return false;
    return sectionHeading.test(cleanText(html.slice(node.start, node.end)).toLowerCase());
  });
  const sectionHtml = html.slice(match.end, next?.start ?? html.length);
  const items = scrapeMediaList(sectionHtml, null, base);
  if (items.length) return items;
  let scope = match.parent;
  while (scope && scope !== root) {
    const found = scrapeMediaList(html.slice(scope.start, scope.end), null, base);
    if (found.length) return found;
    scope = scope.parent;
  }
  return [];
}

export function scrapePagination(html, base = '') {
  const out = {
    currentPage: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false,
    nextPageUrl: null, prevPageUrl: null, pages: [],
  };
  for (const link of extractLinks(html)) {
    const label = link.title.trim();
    const className = link.className.toLowerCase();
    const pageNumber = Number(label)
      || Number(link.href.match(/\/page\/(\d+)/i)?.[1])
      || Number(link.href.match(/[?&]paged?=(\d+)/i)?.[1]) || 0;
    if (pageNumber && (className.includes('page-link') || className.includes('page-numbers')
      || /\/page\/\d+\/?(?:[?#]|$)/i.test(link.href))) {
      const current = /current|active/i.test(className);
      if (!out.pages.some(page => page.page === pageNumber)) {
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
    out.totalPages = Math.max(...out.pages.map(page => page.page));
  }
  return out;
}

/** Parse the theme's inline `const scheduleObj = {...}` weekly release schedule. */
export function extractScheduleObj(html = '') {
  const anchor = /\bscheduleObj\s*=(?!=)/.exec(html);
  if (!anchor) return null;
  const start = html.indexOf('{', anchor.index + anchor[0].length);
  if (start < 0) return null;
  let depth = 0, inString = false, quote = '', escaped = false;
  for (let i = start; i < html.length; i += 1) {
    const char = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) inString = false;
      continue;
    }
    if (char === '"' || char === "'") { inString = true; quote = char; continue; }
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(html.slice(start, i + 1).replace(/'/g, '"'));
          return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
        } catch { return null; }
      }
    }
  }
  return null;
}
