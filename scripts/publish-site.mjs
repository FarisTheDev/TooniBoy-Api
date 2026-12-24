#!/usr/bin/env node
/**
 * Build the gh-pages deployment bundle:
 *   - static Pages console (index.html, app.js, style.css, data/*.json)
 *   - API runtime (api/, src/, package.json, vercel.json) so that Vercel
 *     deployments of the gh-pages branch also serve the working Node API
 *     instead of failing with 500 FUNCTION_INVOCATION_FAILED.
 *
 * Usage: node scripts/publish-site.mjs <staticDir> <outDir>
 */

import { cp, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const [staticDir = 'site', outDir = 'site-bundle'] = process.argv.slice(2);
const root = process.cwd();
const source = resolve(staticDir);
const target = resolve(outDir);

await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true, force: true });
for (const entry of ['api', 'src', 'package.json', 'vercel.json']) {
  await cp(resolve(root, entry), resolve(target, entry), { recursive: true, force: true });
}
// Preserve the dead-host store alongside the snapshot data (bundle's data/ exists already).
await cp(resolve(root, 'data/dead-hosts.json'), resolve(target, 'data/dead-hosts.json'), { force: true });
await writeFile(resolve(target, '.nojekyll'), '');
console.log(`Prepared ${target} (static console + API runtime)`);
