# 04 · Deliver — B+A 视觉语言规格

选定方向：**B 玻璃与光的材质与动效 + A 纸与墨的排版纪律**。
一句话：暖中性的哑光底，浮一层被打磨过的玻璃，只在状态位放一道冷光。安静 90%，燃烧 10%。

## 1. 颜色的两层

原始层不碰（`--dsw-static-*` 由宿主维护）。我们只覆盖别名层，且 light/dark 成对：

| 别名 token | light | dark | 用途 |
|---|---|---|---|
| `--dsw-alias-bg-base` | `#F5F3EF` | `#0C0B0D` | 画布底（暖中性） |
| `--dsw-alias-bg-layer-1` | `#FBFAF7` | `#131215` | 卡片/面板 |
| `--dsw-alias-bg-layer-2` | `#F0EDE7` | `#191A1E` | 次级面、输入槽 |
| `--dsw-alias-bg-layer-3` | `#E7E3DA` | `#202127` | 悬浮层 |
| `--dsw-alias-bg-overlay` | `rgba(20,18,16,.36)` | `rgba(8,7,10,.62)` | 遮罩 |
| `--dsw-alias-border-l1` | `#E4DFD5` | `#26262C` | 发丝线（主力） |
| `--dsw-alias-border-l2` | `#D5CEC0` | `#32333A` | 容器边 |
| `--dsw-alias-border-l3` | `#C4BBA9` | `#42444C` | 强调边 |
| `--dsw-alias-border-l4` | `#A9A08D` | `#565965` | 分隔强线 |
| `--dsw-alias-label-primary` | `#1A1815` | `#F2F0EC` | 正文 |
| `--dsw-alias-label-secondary` | `#5F5A52` | `#A7A5A0` | 次级文字 |
| `--dsw-alias-label-tertiary` | `#8A8378` | `#75747A` | 注脚 |
| `--dsw-alias-brand-primary` | `#4C55C8` | `#94A4FF` | **唯一冷光签名** |
| `--dsw-alias-state-success-primary` | `#3E6B3A` | `#7FB183` | 完成 |
| `--dsw-alias-state-warn-primary` | `#8A5F14` | `#E0AE52` | 注意 |
| `--dsw-alias-state-error-primary` | `#A6362E` | `#E8736A` | 错误 |
| `--dsw-alias-state-idle-primary` | `#8A8378` | `#75747A` | 空闲 |

另加 6 个结构面 token（`--dsw-specific-sidebar-fill` / `-nav-item-active` / `-nav-item-active-accent` / `menu` / `input-major` / `bubble`），
否则侧栏、菜单、输入槽仍是宿主的冷灰，暖纸底会被衬得发脏。实测截图见 `assets/ink-light.png`、`assets/ink-dark.png`。

对比度：正文 `#1A1815` on `#F5F3EF` ≈ 15.6:1；次级 `#5F5A52` ≈ 6.1:1；暗色正文 `#F2F0EC` on `#0C0B0D` ≈ 17:1，次级 ≈ 8.4:1 —— 全部过 AA（大字 3:1 更宽裕）。

## 1.1 v0.3 改版：黑白骨架，四色只做信号

前两版都错在同一件事上：把主题色当成了底色。四色锚的正确分工是**骨架中性、信号着色**——

- `#FFFFFF` / `#0D0D0F`：画布与三层结构面。纯中性，通道差 ≤ 6，不带任何色相。
- `#DBE2EF` 雾蓝：只在「被选中」这一件事上出现（侧栏选中项、浅衬底），亮色系。
- `#3F72AF` 钢蓝：品牌主色，按钮填充、链接、焦点环、选中项前的小竖条。
- `#112D4E` 深海：暗色里的选中面（雾蓝在暗底上会发光，深海才压得住）。

配套修正（上一版遗留）：

- **线条太重的根因**在宿主实现里：`--dsw-alias-border-l1..l4` 是 `rgba(0, 0, 0, 0.04/0.1/0.12/0.16)`，而 `--dsw-elevation-stroke-color` 复用 `border-l3/l4` 去画 0.5px 发丝线。任何不透明覆盖都会把发丝线变成实心深线。现在四档全部是 `rgba(0, 0, 0, α)` / `rgba(255, 255, 255, α)`，α 依次 0.05 / 0.08 / 0.11 / 0.16。
- 代码块、滚动条、气泡、菜单、输入槽全部回到中性灰，不参与配色。
- 状态色保留语义，但饱和度压在能分辨、不抢眼的程度。

对比度（`src/client/tokens.test.ts` 每次跑测试都断言）：亮色正文 17.77:1、次要 6.59:1、品牌 4.96:1；暗色 16.61:1、7.53:1、7.72:1。

另外两条测试把这个分工钉死：骨架面通道差必须 ≤ 6，且「只有 brand / state / 选中态」允许带色相。

## 2. 排版（A 的纪律）

- 字号只用三档：**17 / 14 / 12**，层级靠字重（600 / 400）与颜色，不靠字号膨胀。
- 正文系统无衬线（不用宋体——CJK 小字号下可读性差，这是对 A 的有意偏离）；
  数字与状态用等宽 + `font-variant-numeric: tabular-nums`。
- 行高 1.65 正文 / 1.35 标题；标签用大写 + 字距 `.08em`（仅英文/数字）。
- 代码字体沿用宿主 `--ds-font-family-code`。

## 3. 形状与材质（B 的质感，A 的克制）

- 半径：`12px` 小件（芯片、标签）、`16px` 卡片、`18px` composer、`999px` 胶囊按钮。
- 层次＝**1px 描边 + 一条内高光**，投影只在浮起层用一次（`0 18px 40px rgba(0,0,0,.45)` 暗色 / `0 12px 28px rgba(20,18,16,.10)` 亮色）。
- 玻璃：`backdrop-filter: blur(22px) saturate(150%)`，**只允许出现在 3 类容器**（composer、工具卡片、浮层）。
  `prefers-reduced-transparency: reduce` 时退化为不透明 `bg-layer-1`。
- 颗粒：全屏一层 canvas/背景噪声，`opacity .035`，`mix-blend-mode: overlay`，静态（不是视频）。

## 4. 动效谱（这是「反馈强烈」的落点）

| 档 | 时长 | 曲线 | 用在哪 |
|---|---|---|---|
| T1 反馈 | 90ms | `cubic-bezier(.2,0,0,1)` | 按压、焦点、开关、按钮底色 |
| T2 过渡 | 140ms | `cubic-bezier(.2,0,0,1)` | 悬停上浮、淡出、文字变色 |
| T3 空间 | 220ms | `cubic-bezier(.16,1,.3,1)` | 展开/收起、位移、尺寸变化 |
| T4 面板 | 320ms | `cubic-bezier(.16,1,.3,1)` | 抽屉、浮层、页面级切换 |
| 落定回弹 | 180ms | `cubic-bezier(.34,1.56,.64,1)` | 仅用于 `scale`，峰值 ≤ 1.02 |

规则：
- **只动 `transform` / `opacity` / `filter`**，不动 `width/height/top/left`（触发布局）。
- 状态跃迁用 `steps(2,end)` 阶梯（机械节律），不用平滑淡入——这是 A 留下的语汇。
- 强反馈集中在三处：composer 发送、状态带点亮、工具卡完成闪一次。
- `prefers-reduced-motion: reduce`：全部退化为 ≤120ms 的透明度变化，取消位移与扫光。

## 5. 组件表达

- **composer**：18px 玻璃，内高光 1px，聚焦时描边转 `brand-primary` 并加 2px 外圈 `color-mix(in oklab, brand 22%, transparent)`。
- **状态带**：胶囊，等宽标签，12 格刻度；运行中逐格点亮（18ms 阶梯）+ 一道 260ms 冷光扫过。
- **工具卡**：16px 玻璃；完成时整卡一次 90ms 冷色内高光闪，不改变尺寸。
- **焦点**：`outline: 2px solid brand; outline-offset: 2px` —— 属于本语言，不用默认蓝框。
- **按钮**：胶囊；按下 `scale(.965)` + 亮度 +2%；悬停边缘出现 1px 冷光。

## 6. 光学层：三级，默认最廉价那级

用户在 `jizao-platform/packages/shard/src/vgpu` 指的是 `packages/shared/src/vgpu` 那套 WebGPU 运行时
（`startVgpuEffect`：共享设备 lease、premultiplied surface、dpr 钳制、可见性/IntersectionObserver 暂停、
reduced-motion 静态帧、设备丢失自愈、完整 dispose）。它正好是我们需要的那套生命周期。

但实测后有三个硬约束：

1. **`require("vgpu")` 在 DSH 插件里不可用**。`dsh-client-modules` 的 `require` 只解析「已 materialize 的模块 / 已注册的包工厂 / 静态表名」，
   失败信息是 `require("...") missed the module table — not a materialized module, and no registered package factory`。npm 包必须**打包进 client.js**（本机有 bun，可用 `bun build`）。
2. **WebGPU 在本机无法验证**：`navigator.gpu` 存在但 `requestAdapter()` 返回 null；换 `--enable-unsafe-swiftshader` 起 GPU 进程直接
   `Failed to initialize sandbox` / `GPU process isn't usable. Goodbye.`（DSH 沙箱不允许 Chrome GPU 进程）。所以「DSH 的 Electron 里 WebGPU 能不能拿到 adapter」目前**只是推断**（Chromium 158 在 macOS 上 WebGPU 默认开启）。
3. 因此光学层分三级，默认落在能验证的一级：

| 级 | 内容 | 代价 | 状态 |
|---|---|---|---|
| T0 | 纯 CSS/SVG：颗粒（`feTurbulence` 噪声 data-URI）、暗角、边缘光 | 0 GPU | **本次实现，可验证** |
| T1 | WebGL2 全屏 additive 叠加：动态颗粒、边缘色散、跟随元素的光晕 | 1 个 context | 留接口，未实现 |
| T2 | vgpu（WebGPU）复刻同一套 shader | 需 bundling + adapter | 留接口，未实现 |

T0 已经能给出「有物质」的观感；T1/T2 是把它变成「会呼吸」。启动时探一次 `navigator.gpu.requestAdapter()` 与 `webgl2`，
把结果写进 `data-ink-optics`，后续升级只替换那一层，不动 DOM 与令牌。
