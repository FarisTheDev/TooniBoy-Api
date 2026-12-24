#!/usr/bin/env node
/**
 * Live snapshot + self-test for GitHub Pages.
 *
 * Starts the real API server on the runner (which has full internet access),
 * exercises the public endpoints against the live upstream, and writes static
 * JSON snapshots into `site/data/` for the Pages test console to display.
 *
 * Never throws: transient upstream failures are recorded in status.json so the
 * site still deploys with an honest diagnostic report.
 *
 *   node scripts/live-snapshot.mjs [outputDir]
 */

import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { startServer } from '../src/server.js';
import { BASE_URL } from '../src/config.js';

const outDir = resolve(process.argv[2] || 'site/data');
const status = {
  generatedAt: new Date().toISOString(),
  upstream: BASE_URL,
  node: process.version,
  checks: {},
  errors: [],
};

const writeJson = async (name, value) => {
  await writeFile(join(outDir, name), JSON.stringify(value, null, 2));
};

const getJson = async (url, timeoutMs = 90_000) => {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, body, error: body?.error || null };
  } catch (err) {
    return { ok: false, status: 0, body: null, error: err?.message || 'request failed' };
  }
};

async function main() {
  await mkdir(outDir, { recursive: true });
  const server = await startServer({ host: '127.0.0.1', port: 0 });
  const api = `http://127.0.0.1:${server.address().port}`;
  status.apiSelfTest = true;

  try {
    const health = await getJson(`${api}/health`, 15_000);
    status.checks.health = { ok: health.ok && health.body?.data?.status === 'ok', status: health.status };

    const home = await getJson(`${api}/home`);
    status.checks.home = {
      ok: home.ok && home.body?.success === true,
      status: home.status,
      error: home.error,
      latestEpisodes: home.body?.data?.latestEpisodes?.length || 0,
      latestSeries: home.body?.data?.latestSeries?.length || 0,
      schedule: Boolean(home.body?.data?.schedule),
    };
    if (home.body?.data) {
      await writeJson('home.json', {
        generatedAt: status.generatedAt,
        ...home.body.data,
      });
    }

    const slugFromHome = String(home.body?.data?.latestEpisodes?.[0]?.url || '')
      .match(/\/episode\/([^/?#]+)/i)?.[1];
    const slug = process.env.SNAPSHOT_EPISODE || slugFromHome || 'black-torch-1x12';

    const episode = await getJson(`${api}/episode/${encodeURIComponent(slug)}?resolve=1`, 120_000);
    const servers = episode.body?.data?.servers || [];
    const working = servers.filter(s => s.status === 'resolved');
    status.checks.episode = {
      ok: episode.ok && episode.body?.success === true,
      slug,
      status: episode.status,
      error: episode.error,
      servers: servers.length,
      resolved: working.length,
      stats: episode.body?.stats || null,
    };
    if (episode.body?.data) {
      await writeJson('episode.json', {
        generatedAt: status.generatedAt,
        ...episode.body.data,
      });
    }

    // Exercise /embed, /stream and /player against the first resolved server.
    const first = working[0];
    if (first) {
      const embed = await getJson(`${api}/embed?url=${encodeURIComponent(first.originalUrl)}&json=1`, 60_000);
      status.checks.embed = {
        ok: embed.ok && embed.body?.data?.status === 'resolved',
        status: embed.status,
        videoUrl: embed.body?.data?.videoUrl || null,
      };
      try {
        const streamRes = await fetch(first.streamUrl, {
          headers: { Range: 'bytes=0-1023' },
          signal: AbortSignal.timeout(25_000),
        });
        status.checks.stream = {
          ok: streamRes.ok || streamRes.status === 206,
          status: streamRes.status,
          contentType: streamRes.headers.get('content-type') || '',
          cors: streamRes.headers.get('access-control-allow-origin') || '',
        };
      } catch (err) {
        status.checks.stream = { ok: false, error: err.message };
      }
    } else {
      status.checks.embed = { ok: false, error: 'no resolved server' };
      status.checks.stream = { ok: false, error: 'no resolved server' };
    }

    const playerRes = await fetch(`${api}/player?slug=${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(60_000),
    });
    status.checks.player = {
      ok: playerRes.ok && /failOver/.test(await playerRes.text()),
      status: playerRes.status,
      framable: /frame-ancestors \*/.test(playerRes.headers.get('content-security-policy') || ''),
    };

    const seriesSlug = String(home.body?.data?.latestSeries?.[0]?.url || '')
      .match(/\/series\/([^/?#]+)/i)?.[1];
    if (seriesSlug) {
      const series = await getJson(`${api}/series/${encodeURIComponent(seriesSlug)}`, 60_000);
      status.checks.series = {
        ok: series.ok && series.body?.success === true,
        slug: seriesSlug,
        status: series.status,
        episodes: series.body?.data?.episodes?.length || 0,
      };
      if (series.body?.data) await writeJson('series.json', { generatedAt: status.generatedAt, ...series.body.data });
    }

    const search = await getJson(`${api}/search?q=naruto`, 60_000);
    status.checks.search = {
      ok: search.ok && Array.isArray(search.body?.data?.results),
      status: search.status,
      error: search.error,
      results: search.body?.data?.results?.length || 0,
    };

    // Verify the second supported site (Anime Salt) and its language feeds.
    const salt = await getJson(`${api}/episode/spy-x-family-1x1?site=animesalt&resolve=1`, 120_000);
    const saltServers = salt.body?.data?.servers || [];
    status.checks.animesalt = {
      ok: salt.ok && salt.body?.success === true && saltServers.filter(s => s.type === 'embed').length >= 6,
      status: salt.status,
      error: salt.error,
      title: salt.body?.data?.title || null,
      servers: saltServers.length,
      resolved: saltServers.filter(s => s.status === 'resolved').length,
      languages: saltServers.filter(s => s.type === 'embed').map(s => s.language),
    };

    status.ok = Object.values(status.checks).every(check => check.ok !== false);
  } catch (err) {
    status.ok = false;
    status.errors.push(err?.message || 'snapshot failed');
  } finally {
    await new Promise(resolveClose => server.close(resolveClose));
  }

  await writeJson('status.json', status);
  console.log(JSON.stringify({ ok: status.ok, checks: status.checks, errors: status.errors }, null, 2));

  // Surface results on the Actions run page (visible even without downloading artifacts).
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = Object.entries(status.checks).map(([name, check]) => {
      const details = Object.entries(check)
        .filter(([k, v]) => !['ok', 'status'].includes(k) && v !== null && v !== undefined && v !== false)
        .slice(0, 4)
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join(' · ');
      return `| ${name} | ${check.ok ? '✅' : '❌'} | ${check.status ?? 'n/a'} | ${details} |`;
    });
    const summary = [
      '## TooniBoy-Api live self-test',
      '',
      `Upstream: ${status.upstream} · Generated: ${status.generatedAt}`,
      '',
      '| Check | Result | HTTP | Details |',
      '|---|---|---|---|',
      ...rows,
      '',
      status.errors?.length ? `Errors: ${status.errors.join(' | ')}` : '',
      '',
    ].join('\n');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  }
  if (process.env.GITHUB_OUTPUT) {
    const c = status.checks;
    await appendFile(process.env.GITHUB_OUTPUT, [
      `live_ok=${Boolean(status.ok)}`,
      `home_ok=${Boolean(c.home?.ok)}`,
      `episode_ok=${Boolean(c.episode?.ok)}`,
      `resolved=${c.episode?.resolved ?? 0}`,
      `stream_ok=${Boolean(c.stream?.ok)}`,
      `player_ok=${Boolean(c.player?.ok)}`,
      `live_error=${(status.errors[0] || c.home?.error || c.episode?.error || '').replace(/[\r\n]/g, ' ').slice(0, 160)}`,
      `live_status=${JSON.stringify({ ok: status.ok, checks: status.checks, errors: status.errors })}`,
    ].join('\n') + '\n');
  }
}

main().catch(err => {
  status.ok = false;
  status.errors.push(err?.message || 'fatal');
  mkdir(outDir, { recursive: true })
    .then(() => writeJson('status.json', status))
    .finally(() => { console.error(err); process.exitCode = 1; });
});
