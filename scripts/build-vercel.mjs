#!/usr/bin/env node
/**
 * Bundle the entire Node API into a single, self-contained CommonJS Vercel
 * Function: api/index.js (scoped by api/package.json to "type": "commonjs").
 *
 * Vercel's function launcher has repeatedly failed with
 * FUNCTION_INVOCATION_FAILED when loading ESM across files or after rewrites.
 * A CommonJS bundle has no relative imports, no import.meta, no top-level
 * await, and no dependency on the root package's "type": "module", so it loads
 * on Node 18/20/22/26. The generated file is committed to the repo.
 */

import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
const outfile = resolve(root, 'api/index.js');

await build({
  stdin: {
    contents: "import { handleRequest } from '../src/server.js';\nexport default handleRequest;\n",
    resolveDir: resolve(root, 'api'),
    sourcefile: 'vercel-entry.js',
    loader: 'js',
  },
  outfile,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  define: { 'import.meta.url': 'undefined' },
  legalComments: 'none',
  logLevel: 'warning',
});

// Expose the handler both as module.exports and module.exports.default so
// every Vercel launcher convention resolves the same function.
await writeFile(
  outfile,
  `${await readFile(outfile, 'utf8')}\n`
    + 'const __vercelHandler = module.exports.default || module.exports;\n'
    + 'module.exports = __vercelHandler;\n'
    + 'module.exports.default = __vercelHandler;\n',
);
console.log('Built api/index.js (self-contained Vercel CommonJS function)');
