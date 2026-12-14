/* ────────────────────────────────────────────────────────────
 *  scripts/smoke/site-regression.mts — 站点整体回归冒烟
 *
 *  改动页面后，确认站点其余部分没被牵连：
 *    · 九条路由逐个进入，视图都被激活；2D 画布有实际内容
 *      （龙卷风页是 Flash 播放器，改为等它把游戏载起来）
 *    · Service Worker 已注册、预缓存已写入（离线仍可开局）
 *    · 全程无未捕获异常
 *
 *  用法：node --experimental-strip-types scripts/smoke/site-regression.mts [url] [--routes=home,othello] [--skip-heavy] [--skip-pwa]
 *        默认 url 为 http://localhost:4173；退出码 0 = 全部通过。
 * ──────────────────────────────────────────────────────────── */

import { setTimeout as sleep } from 'node:timers/promises';
import { openEdge } from '../lib/edge.mts';

const ALL_ROUTES = ['home', 'gomoku', 'go', 'xiangqi', 'othello', 'junqi', 'ddz', 'tornado', 'storm', 'campaign'] as const;
const HEAVY_ROUTES = new Set<string>(['go', 'ddz', 'tornado']);

let base = 'http://localhost:4173';
let skipHeavy = false;
let skipPwa = false;
let routeFilter: string[] | null = null;

for (const arg of process.argv.slice(2)) {
  if (arg === '--skip-heavy') {
    skipHeavy = true;
  } else if (arg === '--skip-pwa') {
    skipPwa = true;
  } else if (arg.startsWith('--routes=')) {
    routeFilter = arg
      .slice('--routes='.length)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (!arg.startsWith('-')) {
    base = arg;
  }
}

const routes = (routeFilter ?? [...ALL_ROUTES]).filter((r) => {
  if (!(ALL_ROUTES as readonly string[]).includes(r)) {
    console.warn(`忽略未知路由: ${r}`);
    return false;
  }
  return !(skipHeavy && HEAVY_ROUTES.has(r));
});

type ViewState =
  | { active: boolean; kind: 'flash'; hasPlayer: boolean; statusText: string; painted: null }
  | { active: boolean; kind: 'canvas'; hasCanvas: boolean; painted: number | null };

let pass = 0,
  fail = 0;
const check = (n: string, c: boolean, e = '') => {
  if (c) {
    pass++;
    console.log(`  ok  ${n}`);
  } else {
    fail++;
    console.log(`FAIL  ${n}${e ? `  ${e}` : ''}`);
  }
};

const browser = await openEdge('about:blank', {
  flags: ['--enable-unsafe-webgpu', '--window-size=1280,1000', '--force-device-scale-factor=1'],
  timeout: 15_000,
});
const { evaluate: ev, rpc, on } = browser;
try {
  const errors: string[] = [];
  let documentLoads = 0;
  on('Runtime.exceptionThrown', ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));
  on('Log.entryAdded', ({ entry }) => {
    if (entry.level === 'error') errors.push(entry.text);
  });
  on('Page.frameNavigated', ({ frame }) => {
    if (!frame.parentId && /^https?:/.test(frame.url)) documentLoads++;
  });
  await rpc('Runtime.enable');
  await rpc('Log.enable');
  await rpc('Page.enable');
  await rpc('Page.navigate', { url: `${base}/#/` });
  const bootDeadline = Date.now() + 5000;
  while (Date.now() < bootDeadline) {
    const booted = await ev<boolean>("!!document.querySelector('#view-home.active, .view.active')").catch(() => false);
    if (booted) break;
    await sleep(150);
  }

  // ── 逐个进入待测路由，确认视图激活且画布有内容 ──
  console.log(`== 大厅和游戏路由（${routes.join(', ')}）==`);
  const evSafe = async <T,>(expr: string): Promise<T | null> => {
    try {
      return await ev<T>(expr);
    } catch {
      return null;
    }
  };
  for (const r of routes) {
    await evSafe(`location.hash = '#/${r}'`);
    // 围棋/斗地主加载引擎；龙卷风页要下载并初始化 Flash 播放器内核，采用条件轮询减少无效等待
    if (r === 'tornado') {
      // 播放器元素出现只说明运行时起来了，SWF 还在下载；等状态行清空才算就绪
      const tornadoDeadline = Date.now() + 90_000;
      while (Date.now() < tornadoDeadline) {
        const ready = await evSafe(`(() => {
          const p = document.querySelector('#t-stage ruffle-player');
          const s = document.getElementById('t-status');
          return !!p && (!s || s.classList.contains('hidden'));
        })()`);
        if (ready) break;
        await sleep(300);
      }
    } else {
      await sleep(120);
    }
    const stateExpr = `(() => {
      const v = document.getElementById('view-${r}');
      const active = v ? v.classList.contains('active') : false;
      // 龙卷风页没有 canvas：Flash 播放器由 Ruffle 以自定义元素挂载，
      // 游戏是否真的起来看 t-stage 里有没有 ruffle-player，以及状态行是否已清空。
      if (v && v.querySelector('.ranch-stage')) {
        const host = v.querySelector('#t-stage');
        const player = v.querySelector('ruffle-player');
        const status = document.getElementById('t-status');
        return JSON.stringify({
          active, kind: 'flash',
          hasPlayer: !!player,
          statusText: status && !status.classList.contains('hidden') ? status.textContent : '',
          painted: null,   // Flash 页不按像素计数判定，见下方 ok 条件
        });
      }
      const cvs = v ? v.querySelector('canvas') : null;
      let painted = null;
      if (cvs) {
        const probe = document.createElement('canvas');
        probe.width = 64; probe.height = 64;
        const p = probe.getContext('2d');
        p.drawImage(cvs, 0, 0, 64, 64);
        const d = p.getImageData(0, 0, 64, 64).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i+3] > 8) n++;
        painted = n;
      }
      return JSON.stringify({ active, kind: 'canvas', hasCanvas: !!cvs, painted });
    })()`;
    const readState = async () => {
      const v = await evSafe<string>(stateExpr);
      try {
        return v ? (JSON.parse(v) as ViewState) : null;
      } catch {
        return null;
      }
    };
    const cond = (s: ViewState | null) =>
      !!s && s.active && (s.kind === 'flash' ? s.hasPlayer && !s.statusText : s.painted === null || s.painted > 50);
    let st = await readState();
    if (r !== 'tornado') {
      const deadline = Date.now() + (r === 'go' || r === 'ddz' ? 6000 : 4500);
      while (!cond(st) && Date.now() < deadline) {
        await sleep(200);
        if (!st?.active) await evSafe(`location.hash = '#/${r}'`);
        st = await readState();
      }
    }
    const ok = cond(st);
    const kind = st?.kind ?? 'canvas';
    check(
      `#/${r} 视图激活${kind === 'flash' ? '且 Flash 游戏已挂载' : st?.kind === 'canvas' && st.hasCanvas && st.painted !== null ? '且画布有内容' : ''}`,
      ok,
      JSON.stringify(st ?? { timedOut: true }),
    );
    if (r === 'home') {
      check(
        '大厅显示九张封面且尚未挂载游戏',
        await ev<boolean>(`(() => {
        const covers = Array.from(document.querySelectorAll('#games img'));
        return covers.length === 9 && covers.every(image => image.naturalWidth > 0) && !document.querySelector('.game-page');
      })()`),
      );
      check(
        '重复进入大厅保留原卡片',
        await ev<boolean>(`(async () => {
          const first = document.querySelector('#games .game-card');
          document.querySelector('[data-tab="home"]').click();
          await new Promise(resolve => requestAnimationFrame(resolve));
          return !!first && first === document.querySelector('#games .game-card');
        })()`),
      );
    } else if (ok) {
      check(
        `${r} 使用统一布局和可切换面板`,
        await ev<boolean>(`(() => {
        const root = document.querySelector('.game-page.active');
        if (!root?.querySelector('.board-wrap') || document.querySelectorAll('.view.active').length !== 1) return false;
        root.querySelector('[data-panel=rules]')?.click();
        const visible = !root.querySelector('#${r}-rules')?.hidden && root.querySelector('#${r}-controls')?.hidden;
        root.querySelector('[data-panel=controls]')?.click();
        return visible && !root.querySelector('#${r}-controls').hidden;
      })()`),
      );
    }
  }

  // ── PWA 离线能力：Service Worker 已注册且预缓存就绪 ──
  if (!skipPwa) {
    console.log('== PWA 离线能力 ==');
    const pwa = JSON.parse(
      await ev<string>(`(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      let cacheNames = [];
      try { cacheNames = await caches.keys(); } catch {}
      let precached = 0;
      for (const n of cacheNames) {
        try { precached += (await (await caches.open(n)).keys()).length; } catch {}
      }
      return JSON.stringify({
        swRegistered: !!reg, scope: reg?.scope ?? null,
        caches: cacheNames.length, entries: precached,
      });
    })()`),
    );
    check('Service Worker 已注册', pwa.swRegistered, JSON.stringify(pwa));
    check('首次缓存和切换路由未重载页面', documentLoads === 1, `loads=${documentLoads}`);
    check('预缓存已写入（离线可开）', pwa.entries > 10, `entries=${pwa.entries}`);
  }

  // ── 构建产物完整性 ──
  console.log('== 产物 ==');
  const assets = JSON.parse(
    await ev<string>(`(async () => {
    const list = performance.getEntriesByType('resource').map(e => e.name);
    return JSON.stringify({
      total: list.length,
      sw: list.some(u => /sw\\.js/.test(u)),
      hasRendererChunk: list.some(u => /renderer-/.test(u)),
    });
  })()`),
  );
  check('资源加载正常', assets.total > 3, JSON.stringify(assets));

  console.log('== 全程无未捕获异常 ==');
  const real = errors.filter((e) => !/AudioContext|ServiceWorker|unsupported MIME|favicon/.test(e));
  check('无未捕获异常', real.length === 0, real.slice(0, 3).join(' | '));

  console.log(`\n${fail === 0 ? '✅' : '❌'} regression: ${pass} passed, ${fail} failed`);
} catch (e) {
  console.error('驱动失败:', e);
  fail++;
} finally {
  await browser.close();
}
process.exit(fail ? 1 : 0);
