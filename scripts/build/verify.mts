/* ────────────────────────────────────────────────────────────
 *  scripts/build/verify.mts — 并行静态验证（Biome Lint + 增量 TypeScript）
 *
 *  用法：
 *    npm run verify                # 并行执行 biome lint + 两个 tsconfig 检查
 *    npm run verify -- --build     # 静态检查通过后追加快速构建（vite build --mode fast）
 *    npm run verify -- --check     # 用 biome check（含格式/换行符检查）替代 biome lint
 * ──────────────────────────────────────────────────────────── */

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const isWin = process.platform === 'win32';
const withFastBuild = process.argv.includes('--build') || process.argv.includes('--fast-build');
const withFormatCheck = process.argv.includes('--check');

interface TaskResult {
  name: string;
  code: number;
  ms: number;
  output: string;
}

function runBin(name: string, bin: string, args: string[]): Promise<TaskResult> {
  const start = performance.now();
  const binPath = path.join(projectRoot, 'node_modules', '.bin', isWin ? `${bin}.cmd` : bin);
  const cmd = isWin ? 'cmd.exe' : binPath;
  const cmdArgs = isWin ? ['/d', '/c', binPath, ...args] : args;
  return new Promise((resolve) => {
    const child = spawn(cmd, cmdArgs, {
      cwd: projectRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const chunks: string[] = [];
    child.stdout.on('data', (d: Buffer) => chunks.push(d.toString()));
    child.stderr.on('data', (d: Buffer) => chunks.push(d.toString()));
    child.on('error', (err) => {
      resolve({
        name,
        code: 1,
        ms: Math.round(performance.now() - start),
        output: err.message,
      });
    });
    child.on('close', (code) => {
      resolve({
        name,
        code: code ?? 1,
        ms: Math.round(performance.now() - start),
        output: chunks.join('').trim(),
      });
    });
  });
}

const biomeSubcmd = withFormatCheck ? 'check' : 'lint';
const totalStart = performance.now();
const results = await Promise.all([
  runBin(`biome ${biomeSubcmd}`, 'biome', [biomeSubcmd, '.']),
  runBin('tsc (app)', 'tsc', ['--noEmit']),
  runBin('tsc (tools)', 'tsc', ['-p', 'tsconfig.tools.json']),
]);

let failed = false;
for (const r of results) {
  const icon = r.code === 0 ? 'ok' : 'FAIL';
  console.log(`[verify] ${icon}  ${r.name} (${r.ms}ms)`);
  if (r.code !== 0) {
    failed = true;
    if (r.output) console.error(r.output);
  }
}

if (!failed && withFastBuild) {
  const buildResult = await runBin('vite build --mode fast', 'vite', ['build', '--mode', 'fast']);
  const icon = buildResult.code === 0 ? 'ok' : 'FAIL';
  console.log(`[verify] ${icon}  ${buildResult.name} (${buildResult.ms}ms)`);
  if (buildResult.code !== 0) {
    failed = true;
    if (buildResult.output) console.error(buildResult.output);
  }
}

const totalMs = Math.round(performance.now() - totalStart);
console.log(`[verify] ${failed ? 'FAILED' : 'PASSED'} in ${totalMs}ms`);
process.exit(failed ? 1 : 0);
