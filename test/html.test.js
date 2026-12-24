import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  absolutizeUrl, cleanText, decodeHtml, extractElements, extractLinks,
  extractScheduleObj, extractTermLinks, scrapeMediaList, scrapePagination,
} from '../src/html.js';

const fixture = name => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');

test('decodeHtml handles entities and numeric references', () => {
  assert.equal(decodeHtml('SPY x FAMILY &amp;amp; &#8211; &#x2014;'), 'SPY x FAMILY &amp; – —');
  assert.equal(cleanText('<p>Hello <b>World</b><!-- comment --></p>'), 'Hello World');
});

test('absolutizeUrl cleans entities, JS escapes and relative paths', () => {
  assert.equal(absolutizeUrl('https:\/\/cdn.example\/v\/a.m3u8?x=1\\u0026y=2'), 'https://cdn.example/v/a.m3u8?x=1&y=2');
  assert.equal(absolutizeUrl('/episode/a-1x1/?x=1&#038;y=2', 'https://tooniboy.xyz'), 'https://tooniboy.xyz/episode/a-1x1/?x=1&y=2');
  assert.equal(absolutizeUrl('//image.tmdb.org/t/p/w500/a.jpg', 'https://tooniboy.xyz'), 'https://image.tmdb.org/t/p/w500/a.jpg');
  assert.equal(absolutizeUrl('javascript:alert(1)', 'https://tooniboy.xyz'), '');
  assert.equal(absolutizeUrl('#options-1', 'https://tooniboy.xyz'), '');
});

test('extractElements and extractLinks handle script content and attributes', () => {
  const html = '<script>if (a < b) var x = "<iframe src=\'https://bad.test/\'>";</script><a data-x="1" href="/series/a/?q=1&amp;p=2">A &amp; B</a>';
  assert.equal(extractElements(html, 'iframe').length, 0);
  const links = extractLinks(html, 'https://tooniboy.xyz');
  assert.equal(links.length, 1);
  assert.equal(links[0].title, 'A & B');
  assert.equal(links[0].href, 'https://tooniboy.xyz/series/a/?q=1&p=2');
});

test('scrapeMediaList picks the main card group and parses metadata', () => {
  const items = scrapeMediaList(fixture('home.html'), null, 'https://tooniboy.xyz');
  assert.ok(items.length >= 2);
  const spy = items.find(item => /spy-x-family/.test(item.url));
  assert.ok(spy, 'SPY x FAMILY card should be parsed');
  assert.equal(spy.id, 'post-201');
  assert.equal(spy.title, 'SPY x FAMILY');
  assert.equal(spy.rating, '8.553');
  assert.equal(spy.year, '2022');
  assert.ok(spy.categories.includes('action'));
  assert.match(spy.image, /\/w500\/cH9ASlj/);
});

test('extractTermLinks and extractScheduleObj', () => {
  const series = fixture('series.html');
  assert.deepEqual(extractTermLinks(series, 'categories').map(x => x.name), ['Action & Adventure', 'Comedy']);
  assert.equal(extractTermLinks(series, 'cast').length, 2);
  assert.deepEqual(extractScheduleObj(fixture('home.html')).monday[0].title, 'Naruto Shippuden');
});

test('scrapePagination reads current/next/total', () => {
  const p = scrapePagination(fixture('search.html'), 'https://tooniboy.xyz');
  assert.equal(p.currentPage, 1);
  assert.equal(p.totalPages, 2);
  assert.equal(p.hasNextPage, true);
  assert.equal(p.nextPageUrl, 'https://tooniboy.xyz/s?q=naruto&page=2');
});
