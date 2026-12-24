import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEpisode, parseEpisodes, parseHome, parseSearch, parseSeries } from '../src/parsers.js';

const fixture = name => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');
const BASE = 'https://tooniboy.xyz';

test('parseHome extracts rails and schedule', () => {
  const home = parseHome(fixture('home.html'), BASE);
  assert.equal(home.latestEpisodes.length, 2);
  assert.equal(home.latestSeries.length, 2);
  assert.equal(home.randomSeries.length, 1);
  assert.equal(home.schedule.monday[0].title, 'Naruto Shippuden');
  assert.equal(home.latestEpisodes[0].url, `${BASE}/episode/black-torch-1x12/`);
});

test('parseSearch scopes results to #aa-movies', () => {
  const search = parseSearch(fixture('search.html'), BASE);
  assert.equal(search.results.length, 2);
  assert.ok(search.results.every(item => /naruto/i.test(item.title)));
  assert.equal(search.pagination.hasNextPage, true);
});

test('parseSeries extracts metadata, seasons and episodes', () => {
  const series = parseSeries(fixture('series.html'), BASE, 'spy-x-family');
  assert.equal(series.title, 'SPY x FAMILY');
  assert.equal(series.rating, '8.553');
  assert.equal(series.year, '2022');
  assert.equal(series.status, 'ON AIR');
  assert.equal(series.seasonsCount, 3);
  assert.equal(series.episodesCount, 50);
  assert.equal(series.episodes.length, 2);
  assert.equal(series.episodes[0].episodeNumber, '1x1');
  assert.equal(series.seasons.length, 2);
  assert.equal(series.seasons[0].ajaxUrl, '/series/spy-x-family/season/1');
  assert.ok(series.categories.some(c => /Action/.test(c.name)));
  assert.ok(series.cast.some(c => /Atsumi/.test(c.name)));
});

test('parseEpisodes handles bare AJAX season fragments', () => {
  const eps = parseEpisodes(fixture('season.html'), BASE);
  assert.equal(eps.length, 2);
  assert.equal(eps[0].seasonNumber, 2);
  assert.equal(eps[0].episodeNumber, '2x1');
});

test('parseEpisode extracts language-tabbed iframes, downloads and navigation', () => {
  const ep = parseEpisode(fixture('episode.html'), BASE, 'black-torch-1x12');
  assert.equal(ep.title, 'BLACK TORCH 1x12');
  assert.equal(ep.seasonNumber, 1);
  assert.equal(ep.episodeNumber, 12);
  assert.equal(ep.rating, '8.5');
  assert.equal(ep.servers.length, 3);
  assert.deepEqual(ep.servers.map(s => s.name), ['Ruby', 'Ravok', 'Vidstreaming']);
  assert.equal(ep.servers[0].language, 'Hindi');
  assert.equal(ep.servers[2].language, 'English');
  assert.equal(ep.servers[1].originalUrl, 'https://ravok.buzz/video/438124b4c06f3a5caffab2c07863b617');
  assert.equal(ep.downloads.length, 2);
  assert.equal(ep.downloads[0].url, 'https://rubystm.com/d/1twcfs4iruhg.html');
  assert.equal(ep.downloads[1].quality, '480p');
  assert.equal(ep.navigation.previousEpisode, `${BASE}/episode/black-torch-1x11/`);
  assert.equal(ep.navigation.seriesPage, `${BASE}/series/black-torch/`);
});

test('parseEpisode supports flat tab/lazy-iframe layout', () => {
  const html = `<ul class="aa-tbs aa-tbs-video">
    <li><a href="#options-1">Server 1 Play</a></li><li><a href="#options-2">Vidstream</a></li>
  </ul>
  <span tab="ln0" class="btn rtg active">Play</span><span tab="ln1" class="btn rtg">Vidstream</span>
  <div id="options-1"><iframe data-src="https://ravok.buzz/video/abc" loading="lazy"></iframe></div>
  <div id="options-2"><iframe src="https://vidstreaming.xyz/v/xyz"></iframe></div>`;
  const ep = parseEpisode(html, BASE, 'x-1x1');
  assert.equal(ep.servers.length, 2);
  assert.equal(ep.servers[0].originalUrl, 'https://ravok.buzz/video/abc');
  assert.equal(ep.servers[0].name, 'Play');
  assert.equal(ep.servers[1].originalUrl, 'https://vidstreaming.xyz/v/xyz');
});
