# Agent 开发与验证规范

为缩短改动后的反馈周期，请按改动范围执行**分层验证**，避免每次小改都跑全量生产预压缩和全站 9 路由冒烟。

## 分层验证流程

1. **日常逻辑 / 样式 / 单游戏改动（快反馈）**
   - 运行 `npm run verify`（并行执行 Biome Lint 与增量双 `tsconfig` 类型检查；如需含格式校验可加 `-- --check`）。
   - 如涉及具体游戏引擎逻辑，仅补跑对应单模块冒烟（例如 `npm run test:othello:smoke` 或 `npm run test:tornado:smoke`）。

2. **涉及路由 / 公共外壳 / 构建配置改动（中反馈）**
   - 运行 `npm run verify -- --build`（静态检查通过后执行 `vite build --mode fast`，跳过 Brotli/Gzip 预压缩与 sourcemap）。
   - 本地预览回归使用定向路由或跳过重型引擎：
     - `npm run test:site:fast`（跳过 `go`、`ddz`、`tornado` 三个重型运行时路由）
     - 或定向指定路由：`node --experimental-strip-types scripts/smoke/site-regression.mts --routes=home,othello`

3. **最终交付 / 发版前验收（全量）**
   - 仅在准备合并或部署前运行一次完整 `npm run build`（含 `sync:runtime`、Brotli/Gzip 预压缩与 hidden sourcemap）以及全站 `npm run test:site`。

## 注意事项

- 依赖升级或首次拉取仓库后，若 `public/runtimes/` 缺少运行时文件，请先运行一次 `npm run sync:runtime`。
- `tsconfig.json` 与 `tsconfig.tools.json` 均已开启增量缓存（位于 `node_modules/.cache/`），无需手动清理。
