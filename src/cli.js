#!/usr/bin/env node
/**
 * CLI scraper. Examples:
 *   node src/cli.js home
 *   node src/cli.js search "spy x family"
 *   node src/cli.js series spy-x-family
 *   node src/cli.js episode black-torch-1x12 --resolve
 *   node src/cli.js resolve "https://rubystm.com/d/1twcfs4iruhg.html"
 *   node src/cli.js crawl --episodes 5 -o anime.json
 *   node src/cli.js serve
 */

import { writeFile } from 'node:fs/promises';
import { TooniboyScraper } from './scraper.js';
import { startServer } from './server.js';
import { EMBED_TIMEOUT_MS } from './config.js';

const argv = process.argv.slice(2);
const flag = (name, fallback = undefined) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : fallback;
};
const command = argv[0];

async function output(data, outFile) {
  const text = JSON.stringify(data, null, 2);
  if (outFile) {
    await writeFile(outFile, text, 'utf8');
    console.log(`Wrote ${outFile}`);
  } else {
    console.log(text);
  }
}

async function crawl(limit, episodeLimit, outFile) {
  const scraper = new TooniboyScraper();
  const catalog = await scraper.getCatalog(1);
  const items = catalog.items.slice(0, limit);
  const results = [];
  for (const item of items) {
    const slug = String(item.url || '').match(/\/series\/([^/?#]+)/i)?.[1];
    if (!slug) continue;
    try {
      const series = await scraper.getSeries(slug);
      const episodes = [];
      for (const ep of series.episodes.slice(0, episodeLimit)) {
        const epSlug = String(ep.url || '').match(/\/episode\/([^/?#]+)/i)?.[1];
        if (!epSlug) continue;
        try {
          episodes.push(await scraper.getEpisode(epSlug, { resolve: true, timeoutMs: EMBED_TIMEOUT_MS }));
        } catch (err) {
          episodes.push({ slug: epSlug, error: err.message });
        }
      }
      results.push({ ...series, episodes });
      console.error(`[crawl] ${series.title}: ${series.episodes.length} episodes (${episodes.length} resolved)`);
    } catch (err) {
      results.push({ slug, title: item.title, error: err.message });
    }
  }
  await output({ scrapedAt: new Date().toISOString(), count: results.length, anime: results }, outFile);
}

async function main() {
  const scraper = new TooniboyScraper();
  const outFile = flag('out') === true ? undefined : flag('out');
  const resolve = flag('resolve', command === 'episode' ? true : false) !== false && flag('no-resolve') !== true;
  const page = Number(flag('page', '1')) || 1;

  switch (command) {
    case 'serve':
      await startServer();
      return;
    case 'home':
      await output(await scraper.getHome(), outFile);
      return;
    case 'search': {
      if (!argv[1]) throw new Error('Usage: cli.js search <query>');
      await output(await scraper.search(argv.slice(1).join(' '), page), outFile);
      return;
    }
    case 'series': {
      if (!argv[1]) throw new Error('Usage: cli.js series <slug>');
      await output(await scraper.getSeries(argv[1]), outFile);
      return;
    }
    case 'season': {
      if (!argv[1] || !argv[2]) throw new Error('Usage: cli.js season <slug> <number>');
      await output(await scraper.getSeasonEpisodes(argv[1], argv[2]), outFile);
      return;
    }
    case 'episode': {
      if (!argv[1]) throw new Error('Usage: cli.js episode <slug>');
      await output(await scraper.getEpisode(argv[1], { resolve }), outFile);
      return;
    }
    case 'catalog':
      await output(await scraper.getCatalog(page), outFile);
      return;
    case 'category': {
      if (!argv[1]) throw new Error('Usage: cli.js category <path>');
      await output(await scraper.getCategory(argv[1], page), outFile);
      return;
    }
    case 'letter': {
      if (!argv[1]) throw new Error('Usage: cli.js letter <a-z>');
      await output(await scraper.getLetter(argv[1], page), outFile);
      return;
    }
    case 'movies':
      await output(await scraper.getMovies(page), outFile);
      return;
    case 'resolve': {
      if (!argv[1]) throw new Error('Usage: cli.js resolve <url>');
      await output(await scraper.resolveLink(argv[1]), outFile);
      return;
    }
    case 'crawl': {
      const limit = Number(flag('limit', '10')) || 10;
      const episodeLimit = Number(flag('episodes', '1')) || 1;
      await crawl(limit, episodeLimit, outFile);
      return;
    }
    default:
      console.log(`TooniBoy-Api scraper

Usage:
  node src/cli.js <command> [args] [--out file.json]

Commands:
  home                          Scrape home page rails and schedule
  search <query>                Search anime
  series <slug>                 Series metadata, seasons and episodes
  season <slug> <n>             Episode list for one season (AJAX fragment)
  episode <slug> [--no-resolve] Episode page + resolved players
  catalog [--page n]            Series catalog
  category <path>               Category listing
  letter <a-z>                  Alphabetical listing
  movies                        Movie listing
  resolve <url>                 Resolve any embed/download link
  crawl [--limit n] [--episodes n]
  serve                         Start HTTP API
`);
  }
}

main().catch(err => {
  console.error(`[cli] ${err.message}`);
  process.exitCode = 1;
});
