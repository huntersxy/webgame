/* ────────────────────────────────────────────────────────────
 *  scripts/tornado/sol-monitor.mts — 监控《龙卷风牧场》的存档写入
 *
 *  用途：打开真实浏览器，把 Ruffle/游戏对 localStorage 的每一次读写
 *  都打到控制台，并定期汇总。玩家玩到某个节点（过关、点清除记录、
 *  回菜单）后，把控制台输出整段复制回来即可定位存档时机。
 *
 *  为什么需要它：这个游戏的存档不是「随便玩一会儿就写」，而是绑在
 *  4399 站点对接流程上。靠盲玩猜时机效率太低，直接把写入时刻抓出来。
 *
 *  它监控什么：
 *    · CDP DOMStorage 域：localStorage 的新增/更新/删除/清空（最底层，
 *      任何来源的写入都逃不掉，包括 WASM 里的 Ruffle）
 *    · 调试器上报的 IndexedDB 库变化
 *    · 页面 console 里 Ruffle 的存档相关日志
 *
 *  用法：
 *    node --experimental-strip-types scripts/tornado/sol-monitor.mts            # 无头，自动打开游戏页
 *    node --experimental-strip-types scripts/tornado/sol-monitor.mts --show     # 带窗口（可见），自己玩
 *    node --experimental-strip-types scripts/tornado/sol-monitor.mts --show 90  # 带窗口，90 秒后自动收尾
 *
 *  退出时会打印一段可直接复制的汇总。
 * ──────────────────────────────────────────────────────────── */

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openEdge } from '../lib/edge.mts';
import { previewDist } from '../lib/preview.mts';

const args = process.argv.slice(2);
const SHOW = args.includes('--show');
const LIMIT_S = Number(args.find((arg) => /^\d+$/.test(arg)) || 0);
const out = mkdtempSync(join(tmpdir(), 'webgame-sol-monitor-'));
const server = await previewDist();
const base = server.url;
/* ── 日志收集 ── */
const t0 = Date.now();
const stamp = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
const events: Array<{ at: string; kind: string; detail: string }> = []; // 结构化事件
const consoleLines: string[] = []; // 页面 console

function log(kind: string, detail: string) {
  const line = `[${stamp()}] ${kind}  ${detail}`;
  console.log(line);
  events.push({ at: stamp(), kind, detail });
}

console.log('════════════════════════════════════════════════════');
console.log(' 龙卷风牧场 · 存档写入监控');
console.log('════════════════════════════════════════════════════');
console.log(` 站点: ${base}`);
if (SHOW) console.log(' 模式: 带窗口 —— 请在弹出的浏览器里正常游玩');
else console.log(' 模式: 无头 —— 需要你自己看日志');
if (LIMIT_S) console.log(` 时长: ${LIMIT_S} 秒后自动收尾`);
console.log(' 提示: 请重点尝试  打完一关 / 点选关页「清除记录」/ ESC 回菜单');
console.log('════════════════════════════════════════════════════\n');

const browser = await openEdge(`${base}/#/tornado`, {
  visible: SHOW,
  flags: ['--autoplay-policy=no-user-gesture-required', '--window-size=1100,900', ...(SHOW ? ['--window-position=80,60'] : [])],
  timeout: 20_000,
}).catch((error: unknown) => {
  server.close();
  throw error;
});
const { on, rpc, evaluate } = browser;

on('DOMStorage.domStorageItemAdded', ({ key, newValue }) => log('LS 新增', `${key}  (${newValue.length}B)`));
on('DOMStorage.domStorageItemUpdated', ({ key, newValue }) => log('LS 更新', `${key}  (${newValue.length}B)`));
on('DOMStorage.domStorageItemRemoved', ({ key }) => log('LS 删除', key));
on('DOMStorage.domStorageItemsCleared', ({ storageId }) => log('LS 清空', JSON.stringify(storageId)));
for (const event of ['IndexedDB.databaseCreated', 'IndexedDB.databaseUpdated', 'IndexedDB.databaseDeleted'] as const) {
  on(event, ({ databaseName }) => log('IDB', `${event.slice('IndexedDB.'.length)}  ${databaseName}`));
}
on('Page.frameNavigated', ({ frame }) => {
  if (!frame.parentId) log('导航', frame.url);
});
on('Page.lifecycleEvent', ({ name }) => {
  if (['load', 'DOMContentLoaded', 'freeze'].includes(name)) log('生命周期', name);
});
on('Runtime.consoleAPICalled', ({ args: values }) => {
  const text = values.map((value) => value.value ?? value.description ?? value.type).join(' ');
  consoleLines.push(`[${stamp()}] ${text}`);
});
on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
  const text = exceptionDetails.exception?.description ?? exceptionDetails.text;
  consoleLines.push(`[${stamp()}] [异常] ${text}`);
  if (/storage|shared|sol|save/i.test(text)) log('异常', text.slice(0, 200));
});

await rpc('Runtime.enable');
await rpc('Page.enable');
await rpc('Page.setLifecycleEventsEnabled', { enabled: true }).catch(() => {});
await rpc('DOMStorage.enable').catch(() => log('提示', 'DOMStorage 域不可用，改用轮询'));

/* ── 轮询：每隔 2s 快照一次 localStorage（兜底，防止事件漏报）── */
const snapshot = async () => {
  try {
    const raw = await evaluate<string>(
      `(()=>{const o=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);o.push(k+'|'+(localStorage.getItem(k)||'').length);}return JSON.stringify(o);})()`,
    );
    return JSON.parse(raw || '[]') as string[];
  } catch {
    return null;
  }
};

let lastSnap = JSON.stringify((await snapshot()) || []);
log('初始快照', lastSnap);
console.log('\n（保持这个窗口开着，去玩游戏；下面会持续打印变化）\n');

let pollCount = 0;
const poll = setInterval(async () => {
  pollCount++;
  const s = await snapshot();
  if (s === null) return;
  const str = JSON.stringify(s);
  if (str !== lastSnap) {
    const before = JSON.parse(lastSnap) as string[];
    const added = s.filter((x) => !before.includes(x));
    const removed = before.filter((x) => !s.includes(x));
    if (added.length) log('轮询发现新增', JSON.stringify(added));
    if (removed.length) log('轮询发现消失', JSON.stringify(removed));
    lastSnap = str;
  }
  // 每 15 次（约 30s）打一次心跳，让你知道它还活着
  if (pollCount % 15 === 0) {
    console.log(`[${stamp()}] …监控中，当前 localStorage 共 ${s.length} 个键`);
  }
}, 2000);

/* ── 收尾 ── */
let finishing = false;
async function finish(reason: string) {
  if (finishing) return;
  finishing = true;
  clearInterval(poll);
  console.log(`\n════════════════════════════════════════════════════`);
  console.log(` 收尾（${reason}）`);
  console.log('════════════════════════════════════════════════════');

  const finalKeys = await snapshot().catch(() => null);
  const gameKeys = (finalKeys || []).filter((x) => !/^(workbox|pwa-|__imt)/.test(x));

  console.log('\n── 最终 localStorage ──');
  console.log(gameKeys.length ? gameKeys.join('\n') : '(无游戏存档键)');

  console.log('\n── 捕获到的存档相关事件 ──');
  const storage = events.filter((e) => /^(LS |轮询发现|IDB)/.test(e.kind));
  console.log(storage.length ? storage.map((e) => `[${e.at}] ${e.kind}  ${e.detail}`).join('\n') : '(无)');

  console.log('\n── Ruffle 存档相关 console ──');
  const relevant = consoleLines.filter((l) => /storage|shared|sol|save|不能|存档/i.test(l));
  console.log(relevant.length ? relevant.join('\n') : '(无)');

  console.log('\n── 全部 console（尾部 30 条）──');
  console.log(consoleLines.slice(-30).join('\n') || '(空)');

  const report = [
    `### 龙卷风牧场存档监控报告`,
    `站点: ${base}`,
    `时长: ${stamp()}`,
    ``,
    `#### 最终 localStorage 游戏键`,
    gameKeys.length ? gameKeys.join('\n') : '(无)',
    ``,
    `#### 存档相关事件（共 ${storage.length} 条）`,
    storage.length ? storage.map((e) => `[${e.at}] ${e.kind} ${e.detail}`).join('\n') : '(无)',
    ``,
    `#### 存档相关 console`,
    relevant.length ? relevant.join('\n') : '(无)',
    ``,
    `#### 全部 console 尾部 30 条`,
    consoleLines.slice(-30).join('\n') || '(空)',
  ].join('\n');
  writeFileSync(join(out, 'report.md'), report);
  console.log(`\n报告已写入: ${join(out, 'report.md')}`);
  console.log('（把上面整段复制发给我即可）');

  server.close();
  await browser.close();
  process.exit(0);
}

// Ctrl+C 也能正常收尾
process.on('SIGINT', () => {
  void finish('手动中断');
});

if (LIMIT_S) {
  setTimeout(() => {
    void finish(`${LIMIT_S}s 到期`);
  }, LIMIT_S * 1000);
} else {
  // 无时间限制：靠 Ctrl+C 或关窗口收尾；同时监听页面关闭
  on('Page.frameDetached', () => {
    void finish('页面已关闭');
  });
  on('Inspector.detached', () => {
    void finish('调试会话已关闭');
  });
  await rpc('Inspector.enable').catch(() => {});
  console.log('按 Ctrl+C 结束监控并输出报告。\n');
}
