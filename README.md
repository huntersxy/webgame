<div align="center">

# 🐟 汐兮雨的小鱼池

免注册、无广告、可离线运行的轻量网页游戏平台。棋类 AI 与休闲小游戏全部在浏览器本地计算，不需要服务器参与。

[![Build & Deploy](https://github.com/huntersxy/webgame/actions/workflows/deploy.yml/badge.svg)](https://github.com/huntersxy/webgame/actions/workflows/deploy.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-7-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Biome](https://img.shields.io/badge/Biome-2-60A5FA?logo=biome&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A522.12-339933?logo=nodedotjs&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-%E5%8F%AF%E5%AE%89%E8%A3%85-5A0FC8?logo=pwa&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-2ea44f)

**五子棋** · **围棋** · **中国象棋** · **黑白棋** · **军棋（陆战棋）** · **斗地主** · **龙卷风牧场** · **战役**

</div>

## 游戏

| 游戏 | 路由 | 玩法与技术要点 |
| --- | --- | --- |
| ⚫ 五子棋 | `#/gomoku` | 15×15，人机 / 双人 / AI 互搏，四档难度，求一着与「请神上身」；Rapfi WASM 引擎（含 NNUE 权重） |
| ⚪ 围棋 | `#/go` | 9 / 13 / 19 路，中国规则数子；KataGo 官方最小网络在浏览器内推理，四档难度，候选点、形势判断、AI 互搏 |
| ♞ 中国象棋 | `#/xiangqi` | 完整规则（蹩马腿、塞象眼、飞将、困毙判负）；神经网络与经典引擎二选一，四档难度，棋盘可翻转 |
| ⚫⚪ 黑白棋 | `#/othello` | 8×8 翻转棋（奥赛罗）；位置权重 + 行动力评估、迭代加深 α-β、终局精确求解，四档难度，支持停手自动处理 |
| ⚔️ 军棋 · 陆战棋 | `#/junqi` | 明棋（自定义摆阵）/ 揭棋（暗棋）两种玩法，人机四档难度，AI 互搏观战 |
| 🃏 斗地主 | `#/ddz` | 标准三人玩法（叫分定地主、完整牌型、炸弹/王炸/春天翻倍）；DouZero WP 神经网络在 Web Worker 内推理；彩铅茶楼、Three.js 透视牌桌与横屏手势 |
| 🌪️ 龙卷风牧场 | `#/tornado` | 经典 Flash 小游戏原版：操控龙卷风在农场上卷走东西壮大自己，12 天期限；内置 Flash 播放器，无需安装插件 |
| 🏰 战役 | `#/campaign` | 五子棋守关 AI，当前开放「严防死守」一关 |

## 特性

- **完全本地** — 规则、AI、渲染均在浏览器内完成，不联网也能开局
- **可安装 PWA** — Service Worker 预缓存应用外壳，引擎权重按首次使用落盘，断网也能开局；支持「添加到主屏幕」，引擎权重会申请持久化存储，不会被浏览器在磁盘紧张时回收
- **Web Worker 隔离搜索** — 深度计算在独立线程，界面不卡顿
- **Canvas 2D 渲染** — 木纹棋盘、落子动画、思考过程可视化（深度 / 节点 / 评估 / 主变 / 访问量）
- **Flash 原版游戏免插件运行** — 《龙卷风牧场》以原始 SWF 文件随站点分发，由 [Ruffle](https://ruffle.rs)（Rust 编写、编译为 WebAssembly 的 Flash 播放器）在浏览器内解释执行。播放器内核按需加载并由 Service Worker 缓存，不依赖任何第三方站点
- **程序化音效** — Web Audio 实时合成；音频文件只用于两处配乐（恶魔主题、斗地主牌桌），均按需缓存
- **蜡笔海洋大厅** — 搜索、分类和随机开局。收藏 `#/favorites`、最近玩过 `#/recent` 和头像里的战绩均保存在当前浏览器中。
- **触控与鼠标统一** — Pointer 事件一套代码，手机可直接开局
- **模型随站点分发** — 推理权重均为静态资源，无外部服务调用
- **预压缩分发** — 构建同时产出 brotli 与 gzip 副本，nginx 直接静态下发；WASM 也在压缩范围内（首启少下约 3.2MB）

## 快速开始

需要 Node **22.12+**（Vite 8 的下限）。

```bash
git clone https://github.com/huntersxy/webgame.git
cd webgame
npm install

npm run dev        # 开发服务器 http://localhost:5173
npm run build      # 类型检查 + 生产构建 → dist/
npm run preview    # 预览生产构建
npm run lint       # Biome 静态检查
npm run check      # Biome 检查 + 格式检查
npm run format     # Biome 自动格式化
npm run icons      # 从 scripts/assets/whale.png 生成 PWA 图标，需要 ffmpeg
npm run typecheck  # 检查浏览器代码与 TypeScript 构建脚本
```

以下脚本用无头 Edge 验证真实页面。站点回归默认访问生产预览地址，黑白棋冒烟默认访问开发服务器。龙卷风冒烟会从已生成的 `dist/` 启动临时服务器。

```bash
npm run test:othello:smoke    # 黑白棋浏览器冒烟
npm run test:tornado:smoke    # 龙卷风：Flash 播放器装配、画面内容、输入生效
npm run test:site             # 站点回归：九条路由 + PWA 离线能力
```


## AI 引擎

### 围棋

- **网络**：KataGo 官方最小的正式网络 `g170-b6c96`（3.8MB，6 个残差块 × 96 通道，约 103 万参数），由 TensorFlow.js 在浏览器内前向推理
- **推理后端**：WebGPU → WebGL → WASM → CPU 依次降级；后端能力不足时自动下调访问量，并在界面上标注实际使用的引擎
- **后端调优**：这个网络的开销几乎全在卷积上，因此按后端打开针对性开关（WebGPU 的 `WEBGPU_CONV_SEPARATE_IM2COL_SHADER`、WebGL 的 `WEBGL_USE_SHAPES_UNIFORMS`，集中在 `src/shared/ai/backend-tuning.ts`，必须在 `setBackend` 之前写入才生效）
- **批处理按后端自适应**：GPU 上一次前向的固定开销（提交命令 + 读回）远大于算力本身，批开大一倍能摊薄它、同样的时间预算多跑几次访问；WASM / CPU 没有这段开销可摊，保持小批以免抬高落子延迟
- **换尺寸预热**：WebGL / WebGPU 的卷积着色器按张量形状编译，故 9 / 13 / 19 路各预热一次，玩家中途换棋盘不会卡第一手
- **权重加载**：`.bin.gz` 用浏览器原生 `DecompressionStream` 解压，权重为 fp32；约 3.8MB，仅在进入围棋页时获取
- **输入编码**：KataGo v7 输入（22 个空间平面 + 19 个全局通道），棋盘按实际路数推理；征子与区域归属分别由有预算的征子搜索和 KataGo `calculateArea` 口径计算
- **搜索**：PUCT，策略先验 + 胜率/目差价值，批量叶子评估、虚拟损失、FPU、根节点策略温度与噪声；四档难度由访问量与时间预算决定
- **规则**：中国规则数子，禁止自杀与全局同形，双方连续虚手终局；9/13 路贴目 7 目，19 路 7.5 目；终局按网络归属判定死子，可「继续下棋」复核
- **兜底**：权重未就绪或加载失败时，由内置常识棋应手，对局不会中断
- **验证**：与参考实现 [web-katrain](https://github.com/Sir-Teo/web-katrain) 对拍 6 个局面（9/13/19 路，含提子与中盘），策略 logits、胜率、目差、归属一致

### 中国象棋

面板「引擎」一行可在两套引擎间切换，二者都在本地运行：

**神经网络（默认）**

- 权重 `public/games/xiangqi/models/chess_model.onnx`，8.7MB；AlphaZero 风格 ResNet（128 滤波器 × 6 残差块，策略 + 价值双头），上游 [yingwang/chinese_chess](https://github.com/yingwang/chinese_chess)（MIT）
- 不引入 ONNX Runtime：改用项目内的 TensorFlow.js 复刻前向，ONNX 由自写的极简 protobuf 解析器读取
- 与 onnxruntime 对拍 7 个局面：策略 logits 最大偏差 1.1e-5，价值最大偏差 8.9e-7，top-8 着法一致
- 融合方式为「α-β 负责战术，网络提供先验」：策略 logit 作为根着法先验，价值头作小幅修正，修正幅度按难度设限（恶魔 / 困难 ±8 / ±25，普通 / 简单 ±140 / ±300），高难度档不会因网络判断而放弃战术上更好的着法

**XQWLight 小巫师（经典）**

- 上游 [xqbase/xqwlight](https://github.com/xqbase/xqwlight) 的现成 JavaScript 引擎（GPL-2.0+，约 366KB），自带开局库，含迭代加深、PVS、空步剪枝、静态搜索与置换表
- 由独立 classic worker 加载，GPL 代码与主程序隔离；无需 SharedArrayBuffer 或跨源隔离

**兜底**：所选引擎未就绪或出错时，由内置 α-β 引擎应手（子力 + 位置价值表 + MVV-LVA + 置换表 + 将军延伸 + 静态搜索），面板与思考日志会标注当前引擎。

**思考时间**：恶魔档硬上限 10s、软目标 6s——逐层迭代加深，每层跑完后按上一层耗时预估下一层是否值得再开，未跑完的层一律丢弃（不采用被截断的结果）；局面简单时 2~4s 就收手，复杂局面才接近上限。「求一着」提示走 3s 短预算。

### 五子棋

- [Rapfi](https://github.com/dhbloo/rapfi)（Gomocup 顶级引擎，GPL-3.0）的官方 WebAssembly 版本，含 mix9svq NNUE 评估权重，共约 12MB，随站点分发
- 服务器返回 COOP/COEP 响应头时自动启用多线程构建，否则使用单线程构建
- 四档难度映射到引擎协议的棋力档与每手时间预算；协议层无状态，每手重放棋盘，兼容悔棋与重开
- 兜底：内置 JS 引擎（`src/games/gomoku/`，迭代加深 α-β + PVS + VCF）
- 恶魔档固定使用 Rapfi，引擎未就绪时该档位不可选

### 黑白棋

- **规则**：8×8 棋盘，开局中央四子（黑 e4/d5、白 d4/e5），黑先。落子须沿横、竖、斜任一方向夹住对方棋子，被夹住的棋子全部翻转。某方无合法落点时自动停一手，双方都无法落子时终局按子数判胜负。
- **棋盘表示**：两个 32 位整数的位棋盘（不用 BigInt，深搜里无对象分配），方向移位用 `!(k&7)` 掩码清除绕行位；合法着法与夹击链均以位运算实现。
- **评估**：位置权重（角 500 / 边 40 / 角旁格 −120 / 中心 −18）与行动力差为主要指标，子数差只有极小权重——中盘多子在黑白棋里通常是劣势；进入终局区间后切换为「子数差 + 稳定子」口径。
- **搜索**：迭代加深 α-β + PVS 零窗口试探 + 置换表（Zobrist 式哈希 + 下界/上界标记）+ 静态走法排序；剩余空格 ≤ 14 时改为完全搜索（精确求解），单次搜索有节点硬上限与手数上限保护。
- **四档难度**：预算 60 / 400 / 1600 / 5200 毫秒，深度上限 1 / 4 / 9 / 13；简单档会以一定概率选择次优着法，保证新手也有胜机。
- **交互**：求一着（绿色虚线圈，1800 毫秒预算）与请神上身（紫色「神」标记，每手自动重算）复用恶魔档配置；悔棋为落子前棋盘快照回滚，可撤销停手。
- **验证**：位棋盘实现与朴素 2D 参考实现 200 局逐手对拍零分歧；开局 perft(1..5) = 4 / 12 / 56 / 244 / 1396，与公开数值一致。

### 军棋

- 搜索运行在紧凑棋盘表示上（60 个节点编码进 `Uint8Array`），走法生成、战斗结算与撤销栈均免分配
- 配合后期着法缩减、根节点 PVS、杀手着、跨手保留置换表与静态搜索，各档位迭代加深
- 揭棋信息模型：己方棋子始终可见，对方仅知已暴露的身份；位置、旗区守备与威胁只统计已知信息，暗子按编制先验折算期望威胁
- 明棋支持自定义摆阵并实时校验（军旗入大本营、地雷限后两排、炸弹不进第一排、行营留空）

### 斗地主

- **规则引擎**：`src/games/ddz/rules.ts` 移植自 [DouZero](https://github.com/kwai/DouZero)（Apache-2.0）的走法生成与牌型判定（`move_generator.py` / `move_detector.py` / `move_selector.py`），覆盖全部 15 类牌型（单、对、三、三带一/二、顺子、连对、飞机及其带牌、四带二/两对、炸弹、王炸），压牌过滤与官方一致
- **AI**：DouZero WP（ICML 2021 开源斗地主模型）的三个角色 Q 网络——`landlord.onnx`（373 维输入）、`landlord_up.onnx` / `landlord_down.onnx`（484 维输入），各约 6MB（均 <10MB），随站点分发
- **编码**：`src/games/ddz/encoder.ts` 对齐官方 `env.py` 的 `get_obs` 系列——`x` 为角色相关特征拼接，`z` 为最近 15 手历史重塑为 5×162 喂 LSTM；牌值沿用上游编码（`2=17`、`小王=20`、`大王=30`）
- **推理**：模型在独立 Web Worker 内由 onnxruntime-web（WASM 后端，单线程）前向，主线程只做预取与转发；argmax Q 选走法
- **兜底**：模型加载完成前由内置牌理启发式应战（跟最小、不拆炸弹、对手将走完才交炸弹）；叫分走手牌强度评分表（大王 4 + 小王 3 + 火箭 4 + 炸弹 8 + 2×3 + A×1，≥18 叫 3 分）
- **计分**：底分（叫分值）× 倍数（每次炸弹翻倍，春天/反春再 ×2），地主 ±2 份、农民各 ±1 份

横屏进入牌桌，右上角切换浏览器全屏。点按或横划选牌，双击选同点数，上划出牌，下划清空。空格循环提示，回车出牌，右键不要。左上菜单可更换两位牌友、切换 AI、查看牌谱或重新发牌。手牌从左到右由大到小。再来一局会随机轮换牌友，触发小笼包赌约时原班人马续一局。

- **场景**：`src/games/ddz/scene.ts` 使用 Three.js 和 WebGL 2，在透视相机中绘制桌面、扇形手牌和出牌轨迹。禁用 WebGL 时降级到 Canvas 2D。牌面纹理由 Canvas 动态生成。
- **美术**：`src/games/ddz/art/` 包含生成的茶楼、茶具和牌友图集。`pair*.webp` 分持牌、震惊两排，`pose*.webp` 为每位牌友的九格动作，顺序见 `tea-break.ts`。
- **茶楼互动**：等玩家操作时牌友会消遣、催牌或打盹。对手出牌后剩 1 到 4 张且比玩家少至少 3 张时，每局最多请一次咖啡。玩家最后一手打出至少 8 张直接获胜会触发可跳过的特写，跳过仍会续吃。对白优先使用浏览器提供的本地普通话语音，音效关闭或无可用语音时显示字幕。

旧版素材保留在 `public/games/ddz/`，以下脚本仅用于重建旧版美术。

- **牌面**：Wikimedia Commons 的公有领域牌面矢量图「English pattern playing cards deck」按 13×4 网格拆成 52 张，与程序化绘制的两张王一起拼成雪碧图 `cards.png`（8 列网格，每格 128×192）
- **UI 元件**：桌布（`felt.jpg`）、木质外框（`frame.png`）、牌背、头像、头像框、地主帽、按钮底、徽章、筹码，由 Pillow 程序化绘制
- **重跑**：`python scripts/assets/gen-ddz-art.py`，需要 Pillow 与本机的 Chrome / Edge（用于光栅化矢量牌面，可用 `CHROME_BIN` 指定路径）

牌桌 BGM 为 `public/games/ddz/bgm/ddz-theme.mp3`（经典斗地主配乐），默认关闭，由右上角音符按钮控制；与牌面同属 `/games/ddz/` 目录，走 Service Worker 的运行时缓存。

### 龙卷风牧场

这一页运行的是原作 Flash 小游戏《龙卷风牧场》本体，不是重制版。游戏以原始 SWF 文件随站点分发，由 [Ruffle](https://ruffle.rs) 在浏览器内解释执行——访客不需要安装 Flash 插件，也不需要访问任何第三方站点。

- **播放器**：Ruffle 编译为 WebAssembly，运行时（`ruffle.js` + 带内容哈希的 SIMD core 分块与 `.wasm`）由 `scripts/build/copy-ruffle.mts` 从 npm 包同步到 `public/runtimes/ruffle/`。`ruffle.js` 在运行时按哈希名 `fetch` 这些文件，打包器看不见这些引用，因此必须原样放在 `public/` 下
- **内核选择**：只分发 SIMD 内核（不再拷贝约 23MB 的 vanilla 兜底）。Ruffle 启动时探测 bulk-memory / reference-types / trunc_sat / sign-ext / SIMD，现代浏览器全部原生支持；探测不过的极老环境会明确报错，不会静默播放失败，也不影响其余游戏
- **加载时机**：脚本在进入本页时才注入，不影响首屏与其余游戏；内核与游戏本体走 Service Worker 的运行时 `CacheFirst`，首次进入后即落盘，之后断网也能玩
- **外链拦截**：游戏内有指向原站点的链接，统一配置为 `openUrlMode: "deny"`，点击不会把访客带离本站
- **浏览器冒烟**：`npm run test:tornado:smoke` 用 headless Edge 打开真实页面，确认播放器挂载、画面有实际内容、点击能推进游戏，且 `ruffle.js` / `.wasm` / `.swf` 全部来自本站。像素判定走截图解码（`scripts/smoke/png.mts`）——Ruffle 的画布是 WebGL2 且未开 `preserveDrawingBuffer`，在页面里 `drawImage` 读回来恒为全透明

## 部署

推送 `master` 或手动触发 [deploy.yml](.github/workflows/deploy.yml)：`npm ci → npm run lint → npm run build`。产物在 `dist/`，**仓库不含自动上传步骤**，自行传到任意静态主机即可。

静态主机需为多线程 WASM 配置 `Cross-Origin-Opener-Policy: same-origin` 和 `Cross-Origin-Embedder-Policy: require-corp`。PWA 缓存和构建期预压缩配置在 [vite.config.ts](vite.config.ts)。

`sw.js` 使用固定路径，静态主机应为它返回 `Cache-Control: no-cache`，CDN 也应重新验证。首次缓存不会刷新页面，有新版本时可在大厅点「刷新以更新」，也可关掉站点所有标签页后再打开。

资源版本号纪律（最关键）：更换 `public/` 下任何引擎资源后，同步递增对应版本常量，否则长期缓存与 Service Worker 会让访客继续用旧文件 —— Rapfi `src/games/gomoku/rapfi-assets.ts` · 围棋 `src/games/go/model-assets.ts` · 象棋 NN `src/games/xiangqi/neural/model-assets.ts` · XQWLight `src/games/xiangqi/xqwlight.ts` · 黑白棋 `src/games/othello/egaroucid-assets.ts`。

## 项目结构

```text
webgame/
├── index.html             站点外壳、导航和游戏大厅
├── src/
│   ├── app/               首页、Hash 路由、主题和 PWA 注册
│   ├── games/
│   │   ├── gomoku/        五子棋、开局库和 Rapfi 引擎
│   │   ├── go/            围棋、KataGo 推理和树搜索
│   │   ├── xiangqi/       中国象棋、XQWLight 与 neural/ 神经网络
│   │   ├── othello/       黑白棋、内置搜索和 Egaroucid 引擎
│   │   ├── junqi/         军棋、摆阵和 AI
│   │   ├── ddz/           斗地主、牌理和独立推理 Worker
│   │   ├── tornado/       龙卷风牧场的 Ruffle 播放器宿主
│   │   └── campaign/      五子棋战役、守关 AI 和关卡进度
│   └── shared/
│       ├── ai/            棋类 Worker、消息类型、主线程客户端和 TF.js 后端调优
│       ├── core/          棋类公共类型、搜索工具和外部引擎客户端
│       ├── ui/            通用棋盘样式、音频、计分、日志及 DOM 工具
│       └── assets/        共用头像与配乐
├── public/
│   ├── app/icons/         PWA 安装图标与 Apple Touch 图标
│   ├── games/             按游戏收纳引擎、模型和素材
│   │   ├── gomoku/rapfi/  五子棋 Rapfi 引擎与权重
│   │   ├── go/            围棋 KataGo 权重
│   │   ├── xiangqi/       象棋权重与 XQWLight 引擎
│   │   ├── othello/       黑白棋 Egaroucid 引擎
│   │   ├── ddz/           斗地主素材与角色模型
│   │   └── tornado-ranch/ 保留原有 SWF 路径，兼容玩家存档
│   └── runtimes/          TensorFlow.js、ONNX Runtime 与 Ruffle
└── scripts/
    ├── build/            TypeScript 构建工具与运行时文件同步
    ├── lib/              Edge 调试连接与本地静态预览
    ├── smoke/            TypeScript 浏览器冒烟与截图检查
    ├── bench/            黑白棋基准（npm run bench）
    ├── assets/           PWA 图标和斗地主美术生成
    └── tornado/          Flash 存档诊断和补丁工具
```

`public/` 下的路径会原样进入 `dist/`。游戏和运行时资源按需进入缓存，图标随 PWA 外壳预缓存。龙卷风的截图和存档诊断报告写入系统临时目录，命令行会打印完整路径。

## 接入游戏

1. 在 `src/app/catalog.ts` 登记游戏名、分类、简介、封面和 `load: () => import('../games/<id>/page')`。键名就是 `#/<id>` 的路径。大厅、搜索、收藏和切换菜单共用这份清单。
2. 在 `src/games/<id>/page.ts` 默认导出符合 `GameModule` 的对象。用 `import view from './view.html?raw'` 引入模板，按需导入该游戏的 CSS。参考 `gomoku/page.ts` 的棋盘或 `tornado/page.ts` 的独立播放器。
3. `view.html` 用 `<template data-part="stage">` 放游戏主体，`controls` 放操作。`status`、`actions`、`foot`、`details`、`rules` 可分别补充回合提示、顶部链接、舞台下方提示、详情和规则。未提供的面板不会生成。专属 CSS 可以用 `#view-<id>` 限定作用范围，用 `--game-width` 定制宽度。
4. `mount({ root, ai, audio })` 只在首次进入时调用，返回 `enter()` 和可选的 `leave()`。切换游戏时保留已挂载的 DOM 和控制器，刷新页面后仅保留游戏主动保存的数据。棋类可复用 `boardPage` 的重绘和预热。模板内的元素 ID 要在所有游戏中唯一。

## 开发约定

- 改某款游戏时，先到对应的 `src/games/<游戏名>/`。`view.html` 是页面，`controller.ts` 处理操作和对局状态，`render.ts` 用于绘制。规则和 AI 也放在同一目录。
- `src/app/game.ts` 提供对局外壳。`src/app/router.ts` 按路由加载游戏模块，忽略切换页面后才完成的旧请求。
- 样式入口在 `src/app/styles.css`。公共样式放在 `app/` 或 `shared/ui/`，游戏专用样式放在对应游戏目录。
- 游戏与构建代码分别通过 `tsconfig.json` 和 `tsconfig.tools.json` 做严格类型检查。棋类 `AIBridge` 按请求 ID 匹配 Worker 响应。

## 技术栈

- **TypeScript**（strict）· **Vite 8**
- **Web Workers** — 搜索与推理独立线程
- **TensorFlow.js** — 围棋与象棋神经网络推理，后端按需动态加载
- **Ruffle / WebAssembly** — 《龙卷风牧场》的 Flash 运行时
- **Canvas 2D / Web Audio** — 各棋类渲染与程序化音效

## 许可与致谢

本项目代码以 [MIT](LICENSE) 许可发布。内置的第三方引擎与模型：

| 组件 | 许可 | 说明 |
| --- | --- | --- |
| [Rapfi](https://github.com/dhbloo/rapfi) | GPL-3.0 | 五子棋 WASM 引擎与 NNUE 权重，作为独立资源分发 |
| [XQWLight](https://github.com/xqbase/xqwlight) | GPL-2.0+ | 象棋经典引擎，由独立 worker 加载 |
| [KataGo 神经网络](https://katagotraining.org/network_license/) | KataGo Neural Network License | 围棋权重，声明见 `public/games/go/NOTICE.md` |
| [yingwang/chinese_chess](https://github.com/yingwang/chinese_chess) | MIT | 象棋神经网络权重 |
| [TensorFlow.js](https://github.com/tensorflow/tfjs) | Apache-2.0 | 推理运行时 |
| [Ruffle](https://github.com/ruffle-rs/ruffle) | MIT / Apache-2.0 | Flash 播放器运行时（`public/runtimes/ruffle/`，附两份许可原文） |
| [English pattern playing cards deck](https://commons.wikimedia.org/wiki/File:English_pattern_playing_cards_deck.svg) | 公有领域 | 斗地主牌面矢量图，由 `scripts/assets/gen-ddz-art.py` 切分并光栅化 |

大厅插图、游戏封面和小鲸鱼图标采用参考图的蜡笔彩绘风格。标题使用 [站酷快乐体](https://github.com/googlefonts/zcool-kuaile) 的本地子集，许可见 `public/app/OFL.txt`。新增标题缺字时会回退到系统字体。

《龙卷风牧场》的游戏本体是第三方 Flash 小游戏，以原始 SWF 文件随站点分发，仅作演示与存档用途；其著作权归原作者所有。

实现过程中参考过的开源项目（不包含其代码）：[web-katrain](https://github.com/Sir-Teo/web-katrain)（围棋管线对照与回归基准）、[lightvector/KataGo](https://github.com/lightvector/KataGo)（网络结构与输入定义）。
