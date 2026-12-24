import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, stat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));

test('published gh-pages bundle contains both the static console and the Vercel API runtime', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'tb-publish-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const out = join(dir, 'bundle');
  await run(process.execPath, ['scripts/publish-site.mjs', 'site', out], { cwd: root });

  for (const entry of [
    'index.html', 'app.js', 'style.css', 'data/status.json', '.nojekyll',
    'api/index.js', 'src/server.js', 'package.json', 'vercel.json',
  ]) {
    await assert.doesNotReject(stat(join(out, entry)), `missing ${entry}`);
  }
});
