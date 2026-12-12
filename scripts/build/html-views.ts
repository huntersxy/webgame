import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { normalizePath, type Plugin } from 'vite';

const include = /^[ \t]*<!-- include:(src\/(?:app|games\/[a-z-]+)\/view\.html) -->$/gm;

export function htmlViews(): Plugin {
  let root: string;
  return {
    name: 'html-views',
    configResolved(config) {
      root = config.root;
    },
    buildStart() {
      const shell = readFileSync(resolve(root, 'index.html'), 'utf8');
      for (const [, path] of shell.matchAll(include)) this.addWatchFile(resolve(root, path));
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(include, (_, path: string) => readFileSync(resolve(root, path), 'utf8').trimEnd());
      },
    },
    handleHotUpdate({ file, server }) {
      const path = normalizePath(relative(root, file));
      if (!/^src\/(?:app|games\/[a-z-]+)\/view\.html$/.test(path)) return;
      server.ws.send({ type: 'full-reload', path: '*' });
      return [];
    },
  };
}
