#!/usr/bin/env node
// Installing the Orca plugin does not run npm install or a build, so commit the bundled
// screen and server files. Regenerate with `npm run plugin:build`; CI checks for drift.
import {build} from 'esbuild';
import {chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pluginDir = join(root, 'plugin');
const distDir = join(root, 'dist');

if (!existsSync(join(distDir, 'index.html'))) {
  throw new Error('dist/index.html is missing. Run npm run build first.');
}

const webDir = join(pluginDir, 'web');
rmSync(webDir, {recursive: true, force: true});
cpSync(distDir, webDir, {recursive: true, dereference: true});

await build({
  absWorkingDir: root,
  entryPoints: ['bin/orca-bot-chat.mjs'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: join(pluginDir, 'cli.mjs'),
  legalComments: 'eof',
  logLevel: 'warning',
  minify: true,
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
});

chmodSync(join(pluginDir, 'cli.mjs'), 0o644);

await build({
  absWorkingDir: root,
  entryPoints: ['plugin/src/worker.mjs'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: join(pluginDir, 'worker.mjs'),
  legalComments: 'eof',
  logLevel: 'warning',
  minify: true,
});

const panel = await build({
  absWorkingDir: root,
  entryPoints: ['plugin/src/panel.ts'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  legalComments: 'eof',
  logLevel: 'warning',
  minify: true,
});

const template = readFileSync(join(pluginDir, 'src/panel.html'), 'utf8');
const css = (
  await build({
    absWorkingDir: root,
    entryPoints: ['plugin/src/panel.css'],
    bundle: false,
    write: false,
    minify: true,
    logLevel: 'warning',
  })
).outputFiles[0].text;
const script = panel.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = template
  .replace('/*__PANEL_CSS__*/', () => css)
  .replace('/*__PANEL_JS__*/', () => script);
mkdirSync(pluginDir, {recursive: true});
writeFileSync(join(pluginDir, 'panel.html'), html);
