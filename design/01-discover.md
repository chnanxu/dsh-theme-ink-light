# 01 · Discover — DSH 的现有视觉语言与可改面

> 依据：ASAR 内源码（`dsh-client-ui-theme` / `dsh-client-ui-layout` / `dsh-client-ui-primitives`）、
> `docs/subsystems/slots.zh.md`、插件市场 14,730 条快照、以及在一次性 profile（端口 3099）里
> 真实加载本插件后的运行时观测。所有结论标注了证据来源与边界。

## 1. 现有语言的三根柱子

| 柱子 | 事实（源码位置） | 含义 |
|---|---|---|
| 颜色 | `design-platform.css`：`--dsw-static-*` 原始色阶 → `--dsw-alias-*` 语义别名（bg / border-l1~l4 / label / brand / state）→ `--dsw-specific-*` 组件专用 | 改配色＝覆盖别名层，成对给 light/dark |
| 质感 | 发丝描边承担层级：`--dsw-elevation-panel/prominent/soft` 是 0.5px 描边＋柔光，而非投影；菜单 `--dsw-menu-backdrop-filter: blur(40px) saturate(150%)`；darwin 侧栏 tint+wash 叠 vibrancy | 层次靠「线」和「透」而不是「影子」 |
| 动效 | `base.css`：`--ds-ease-in-out: cubic-bezier(.4,0,.2,1)`，时长 0.1/0.2/0.3s；`AppFrame.module.css` 用 `[data-animating]` 门控 grid 过渡、`[data-dragging]` 关掉过渡 | 有统一曲线，但**没有统一的动效语汇** |

**关键实测（口径：`@deepseek-ai/dsh-client-*` 下 513 个 css/tsx 文件）**：`transition` 声明 125 处，
其中只有 46 处用 `var(--ds-ease-in-out)`、集中在 9 个文件；时长变量仅 13 处/5 个文件；
43 个文件自带 `prefers-reduced-motion` 分支；只有 2 个文件用 `will-change`。

→ 推论：**「改一个缓动变量重塑全站动效」不成立**。宿主动效是逐组件手写的，改 token 只能影响那 9 个文件。
想要「动画反馈强烈」，必须把动效放在插件自有的组件上。

## 2. 可改面（按风险排序）

1. **令牌层（零风险）**：`ctx.theme.overrideTokens(source, {token: {light, dark}})`，成对值，分层叠加。
   实测：装进 profile 后 `getComputedStyle(body)` 立刻读到 `--dsw-alias-bg-base: #121110`、`--dsw-alias-brand-primary: #E0664A`。
2. **主题注册（零风险）**：`ctx.theme.register({id, colorScheme, tokens, icons})` —— 能整体换一套色相，
   还能换产品图标（完整 SVG，多色可用 `currentColor`）。
3. **自有样式（低风险）**：插件自持 `<style>`，选择器**只写自己的类名**。宿主类名是哈希的，
   写宿主选择器＝追构建产物（市场证据：dsh-claude-style 自带 483KB CHANGELOG，大半是追类名变化）。
4. **槽位组件（中风险）**：`ctx.slots.inject(key, () => ctx.slots.register({name, id, order}, Component))`。
   实测踩坑：直接 `register` 会抛 `slot "conversation.composer.dock" is not declared (a parent entry's children table must declare it)`；
   必须走 `inject`，等 `conversation.composer.bar` 把槽位声明出来。
5. **宿主 DOM 改样式（高风险）**：能做（市场里 90 处 `querySelectorAll` 的先例），但把版本耦合写进维护成本。

## 3. html-in-canvas：能实现，但只能当「光学层」

在真机 Chrome 158 上跑了探针（`tools/html-in-canvas-probe.html`，foreignObject → `<img>` → canvas → `ImageBitmap`）：

- **机制成立**：DOM 子树序列化成 SVG `foreignObject`、解码成图、画进 canvas、读回像素、可上 WebGL 纹理。
- **它是单向像素**：不能交互、不能选中文字、不被读屏看见。所以它永远不能是 UI 的渲染器。
- **跨进 SVG 文档的东西会丢**：外部样式表、宿主 CSS 变量、外部字体都不跟着走，必须逐元素内联计算样式、
  字体要么内嵌要么退回系统字体。`backdrop-filter`（毛玻璃）采不到样 —— 玻璃感只能在 DOM 层做。
- **性能**：本机无头环境测出的数字（1200×129 面板 0.1–9ms 波动）被缓存与合成器延迟污染，
  不能当结论；可信的判断是「局部、限频、或在转场上用一次」可行，「1440×960 每帧重拍」不可行。

→ 结论：把它做成**覆盖在 UI 上的光学层**（胶片颗粒、边缘折射高光、转场快照、粒子余晖），
用 portal 挂到 body，`pointer-events:none`，`prefers-reduced-motion` 时整层不装。

## 4. 界面清单（要重塑的每一处）

侧栏（darwin 毛玻璃）／会话正文与 hero 区／composer chain（含 dock、bar 两个槽位）／工具调用卡片
（ui-tool）／审批与问题卡片／设置面板／右栏面板（文件、终端、预览）／轨迹与计划／通知与 toast／
空态与加载态。

## 5. 约束

- 只做浏览器半部，不碰 Host；样式与监听全部进 `ctx.effect` 并返回清理。
- 明暗两套必须成对；对比度按 AA 起；`prefers-reduced-motion` 一律降级到「无位移、无扫光」。
- 不改 app root DOM 结构，不叠第二个应用外壳。
- 本机 dsh 版本 0.2.3-alpha.2；`pnpm` 需经 corepack 垫片（`/tmp/pnpmbin/pnpm`）。

## 6. 张力（设计要回答的问题）

1. **DSH 的克制** vs **用户要的强反馈**：反馈强度必须集中在少数「动」的构件上，其余保持安静，否则整体变吵。
2. **材质**（纸、玻璃、金属）几乎都要靠 CSS 的渐变与描边伪造，canvas 只能添一层光学噪声 —— 材质必须先在 DOM 层成立。
3. **性能**：玻璃/模糊是合成器最贵的属性；大面积 backdrop-filter + 每帧 canvas 会两头烧。
