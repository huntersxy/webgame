import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { constants as zlibConstants } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { compression } from 'vite-plugin-compression2';
import { VitePWA } from 'vite-plugin-pwa';

// Rapfi 多线程 WASM 引擎依赖 SharedArrayBuffer，浏览器要求页面处于
// cross-origin isolated 状态（服务器必须返回这两个响应头）。
// 生产环境由 nginx 配置同样的头（见 README 部署一节）。
const crossOriginIsolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// 按需缓存游戏资源与共享运行时。模型、WASM 与 SWF 在首次使用时才下载。
const RUNTIME_DIRS = ['games', 'runtimes'];
const engineAssetPattern = /\/(?:runtimes\/|games\/.+\.(?:onnx|wasm|data|swf|bin)$)/i;
const gameAssetPattern = /\/games\//;
const ddzPosePattern = /\/assets\/c\d+_s\d+-[^/]+\.webp$/i;

const pwaIcons = [
  { src: 'app/icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
  { src: 'app/icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
  { src: 'app/icons/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' as const },
];

/**
 * 不值得再压一遍的文件。
 *
 * 注意 **不要** 把 `.wasm` 加进来——实测 Rapfi / Egaroucid / TF.js 的 wasm 用 brotli
 * 能压掉 47%~76%（rapfi-single.wasm 1192KB → 291KB），而它们在引擎首次加载的
 * 关键路径上，是收益最大的一类。
 *
 * 真正该跳过的是「压了几乎不省」和「本来就已压缩」的：
 *   · `.data`（Rapfi NNUE 权重 9.7MB）实测只省 4%
 *   · `.onnx`（象棋权重 8.5MB）实测只省 7%
 *   · 图片 / 音视频 / woff2 / 已有的 .br·.gz —— 都是已压缩格式
 *   · `.map` —— sourcemap 只在开 devtools 时才拉，不值得付构建时间
 */
const NOT_WORTH_COMPRESSING = /\.(png|jpe?g|gif|webp|avif|ico|m4a|mp3|ogg|woff2?|data|onnx|br|gz|zst|map)$/i;

/**
 * 剔除 onnxruntime 打包时自动产出的 ort-wasm 兜底拷贝（约 20MB 部署体积）。
 *
 * ddz-worker 在 configureEnv() 里已把 wasmPaths 固定指向 /runtimes/onnx/（public/ 下由
 * copy-ort-wasm.mjs 维护的拷贝），任何会话创建都先走它；Vite 按
 * `new URL(..., import.meta.url)` 照常 emit 的这份 assets/ort-wasm-* 只是
 * 「wasmPaths 未设置」时的兜底分支，运行时永远取不到——连同预压缩副本纯属死重。
 *
 * ① generateBundle：从 bundle 里直接摘掉，压根不写出（预压缩插件若已追加
 *    .br/.gz，一并按同一模式删除；先删后压、先压后删两种顺序都覆盖）。
 * ② closeBundle：落盘后的兜底扫描，把 dist/assets 里残存的同类文件补删掉。
 */
/**
 * 为入口文档、Service Worker 脚本与清单禁止强缓存，避免本地预览或代理服务器
 * 缓存旧版 `sw.js` / `index.html` 导致用户被锁死在历史版本。
 */
function noCacheEntryDocs(): Plugin {
  const ENTRY = /^\/(?:$|index\.html|sw\.js|manifest\.webmanifest)(?:\?|$)/;
  const attach = (middlewares: {
    use: (fn: (req: { url?: string }, res: { setHeader: (k: string, v: string) => void }, next: () => void) => void) => void;
  }) => {
    middlewares.use((req, res, next) => {
      if (req.url && ENTRY.test(req.url)) res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      next();
    });
  };
  return {
    name: 'no-cache-entry-docs',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

function dropInertOrtWasm(): Plugin {
  const INERT = /(^|\/)ort-wasm-simd-threaded[^/]*\.(?:wasm|mjs|js)(?:\.(?:br|gz))?$/;
  let assetsDir = path.resolve('dist', 'assets');
  return {
    name: 'drop-inert-ort-wasm',
    apply: 'build',
    configResolved(cfg) {
      assetsDir = path.resolve(cfg.root, cfg.build.outDir, 'assets');
    },
    generateBundle(_options, bundle) {
      for (const key of Object.keys(bundle)) {
        if (INERT.test(key)) delete bundle[key];
      }
    },
    async closeBundle() {
      const files = await readdir(assetsDir).catch(() => [] as string[]);
      for (const f of files) {
        if (INERT.test(f)) await rm(path.join(assetsDir, f), { force: true });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isFast = mode === 'fast' || process.env.FAST_BUILD === '1';

  return {
    build: {
      target: 'es2022',
      outDir: 'dist',
      // hidden：仍产出 .map 供本地与 DevTools 排查，但 JS 里不写
      // sourceMappingURL——生产站不因此暴露可直接下载的源码，
      // 静态部署时可以排除 .map。快速验证模式（--mode fast / FAST_BUILD=1）跳过 sourcemap。
      sourcemap: isFast ? false : 'hidden',
      // Oxc 压缩器（Rust 实现），比 esbuild 更快且压缩率略好
      minify: 'oxc',
    },
    worker: {
      format: 'es',
    },
    plugins: [
      ...(isFast
        ? []
        : [
            // ── 预压缩（两档，因为 wasm 的性价比拐点明显更低）────────────────────
            // 产物同时带 .br 与 .gz：nginx 用 brotli_static / gzip_static 直接下发，
            // 省掉每次请求的运行时压缩；没有 brotli 模块的环境还能退回 gzip。

            // ① 代码与小文本：brotli q=11。文件小、收益大（510KB 的 JS 块 → 58KB），
            //    慢一点也完全值得。
            compression({
              include: /\.(html|xml|css|json|js|mjs|svg|yaml|yml|toml)$/i,
              algorithms: [
                ['brotliCompress', { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 } }],
                ['gzip', { level: 9 }],
              ],
              threshold: 1024,
              exclude: NOT_WORTH_COMPRESSING,
              skipIfLargerOrEqual: true,
            }),

            // ② WASM：brotli q=9。实测 q=11 相对 q=9 只多省 3~7 个百分点，却要多花
            //    十几秒构建时间（egar.wasm 单文件 q=11 要 4.1s、q=9 只要 0.27s），
            //    而 wasm 压缩本身是收益最大的一类（rapfi-single.wasm 1192KB → 286KB）。
            compression({
              include: /\.wasm$/i,
              algorithms: [
                ['brotliCompress', { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 9 } }],
                ['gzip', { level: 9 }],
              ],
              threshold: 1024,
              skipIfLargerOrEqual: true,
            }),
          ]),
      VitePWA({
        strategies: 'generateSW',
        registerType: 'prompt',
        injectRegister: null,
        manifestFilename: 'manifest.webmanifest',
        // 不用 includeAssets：它是相对 public/ 解析的，够不到 src/shared/assets/ 里带哈希的
        // 构建产物（恶魔头像就在那儿）；而 public/ 下的图标已被上面的 png glob 覆盖。
        manifest: {
          id: '/',
          name: '汐兮雨的小鱼池',
          short_name: '小鱼池',
          description:
            '免注册、无广告、可离线运行的网页游戏平台：五子棋、围棋、中国象棋、黑白棋、军棋与休闲小游戏，AI 全部在浏览器本地计算。',
          lang: 'zh-CN',
          dir: 'ltr',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui', 'browser'],
          orientation: 'any',
          background_color: '#edf6ff',
          theme_color: '#416fd5',
          categories: ['games', 'entertainment'],
          icons: pwaIcons,
        },
        workbox: {
          // 预缓存应用外壳：HTML / JS / CSS / SVG / 核心图片。
          globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
          globIgnores: [
            '**/*.map',
            'sw.js',
            'workbox-*.js',
            // 斗地主 36 张台词动作图集已带内容哈希，走按需 CacheFirst，不阻塞 SW 安装与版本切换。
            'assets/c*_s*.webp',
            // 这四个会被插件**自动**加入预缓存（manifest.icons 里声明的图标 + manifest
            // 本身），glob 再匹配一次就会各来一遍。这里显式挡掉，保证清单零重复。
            ...pwaIcons.map(({ src }) => src),
            'manifest.webmanifest',
            ...RUNTIME_DIRS.map((d) => `${d}/**`),
          ],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          // 单页应用：任何导航请求回落到预缓存好的 index.html。
          // 路由本身走 hash，不依赖服务器重写。
          navigateFallback: '/index.html',
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          // 不在 SW 线程安装期强行 skipWaiting，避免刷新旧 index.html 时新 SW 抢先删除旧入口 JS；
          // 改由已正常启动的页面（src/app/pwa.ts）在安全时机主动发送 SKIP_WAITING 并自动刷新。
          skipWaiting: false,
          runtimeCaching: [
            {
              // 带内容哈希的斗地主专属立绘图集：首访缓存，换版自动生成新哈希 URL。
              urlPattern: ddzPosePattern,
              handler: 'CacheFirst',
              options: {
                cacheName: 'pond-ddz-poses',
                expiration: { maxEntries: 64, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // 按版本路径管理的重型引擎二进制（ONNX / WASM / NNUE / SWF）
              urlPattern: engineAssetPattern,
              handler: 'CacheFirst',
              options: {
                cacheName: 'pond-engine-assets',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // 未带哈希的游戏牌面/配置资源：离线走缓存，在线自动后台校验刷新
              urlPattern: gameAssetPattern,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'pond-game-assets',
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // 音频（恶魔主题 BGM 3.2MB、斗地主牌桌 BGM 2.1MB）：
              // 离线优先，在线静默校验更新
              urlPattern: /\.(m4a|mp3)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'pond-media',
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: { enabled: false },
      }),

      // ── 死资产剔除：ort-wasm 兜底拷贝（约 20MB），详见函数注释 ──
      dropInertOrtWasm(),
      noCacheEntryDocs(),
    ],
    server: {
      port: 5173,
      // 不自动开浏览器：本机常有正在使用的窗口，自动弹出会打断手上的事。
      open: false,
      headers: crossOriginIsolationHeaders,
    },
    preview: {
      port: 4173,
      headers: crossOriginIsolationHeaders,
    },
  };
});
