import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const entries: Record<string, string> = {
  othello: 'othello-bench.mts',
  'othello-endgame': 'othello-endgame-bench.mts',
};
const name = process.argv[2];
const entry = Object.hasOwn(entries, name) && entries[name];
if (!entry) throw new Error('用法：npm run bench -- othello 或 npm run bench -- othello-endgame');

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const bundle = Buffer.from(outputFiles[0].contents).toString('base64');
await import(`data:text/javascript;base64,${bundle}`);
