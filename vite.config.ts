import react from '@vitejs/plugin-react';
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import type {Plugin} from 'vite';
import {defineConfig} from 'vitest/config';
import {pruneAstryxCss} from './scripts/prune-astryx-css.mjs';

// The app icons live once in plugin/web. Keep them there and emit them into dist
// so builds and the dev server serve the same files without a second copy.
const WEB_ICONS = [
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  'badge-96.png',
];

type BundleItem = {
  type: string;
  fileName: string;
  code?: string;
  source?: string | Uint8Array;
};

function pluginWebAssets(): Plugin {
  let root = process.cwd();
  return {
    name: 'orca-bot-chat-plugin-web-assets',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (!WEB_ICONS.includes(path)) return next();
        try {
          const bytes = readFileSync(join(root, 'plugin', 'web', path));
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'no-store');
          res.end(bytes);
        } catch {
          next();
        }
      });
    },
    generateBundle(_options, bundle) {
      for (const name of WEB_ICONS) {
        const file = join(root, 'plugin', 'web', name);
        if (!existsSync(file)) {
          this.error(`missing plugin/web/${name}`);
          return;
        }
        this.emitFile({type: 'asset', fileName: name, source: readFileSync(file)});
      }
      const items = Object.values(bundle) as BundleItem[];
      let corpus = '';
      for (const item of items) {
        if (item.type === 'chunk') corpus += `${item.code || ''}\n`;
        else if (!item.fileName.endsWith('.css') && typeof item.source === 'string') {
          corpus += `${item.source}\n`;
        }
      }
      for (const item of items) {
        if (item.type !== 'asset' || !item.fileName.endsWith('.css')) continue;
        const source =
          typeof item.source === 'string' ? item.source : Buffer.from(item.source || '').toString('utf8');
        item.source = pruneAstryxCss(source, corpus);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), pluginWebAssets()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/components/patterns/test-setup.ts'],
  },
});
