# 墨光 · Ink & Light — DSH 主题样式插件设计方案

> 状态：方向已定稿待复核，竖切片代码随文附上，**尚未安装、尚未实测**。
> 证据基础：只读 ASAR 内源码（`dsh-client-ui-theme`、`dsh-client-ui-layout`、`design-platform.css` 及其余 513 个客户端 CSS/TSX 文件）+ 静态统计。
> 未覆盖：浏览器实测帧率、对比度实测、`cordis_inspect` 的运行时返回（本机该工具只回 provider 目录，不执行方法）。

---

## 0. 一句话命题

> **印刷品的骨架，机械仪表的节律，只留一处光学签名。**

安静的地方彻底安静（描边、留白、字阶），反馈的地方短促有力（90–140ms、无弹性过冲、阶梯化到位），全局只有一处会「呼吸」的发光元素。

---

## 1. DSH 的样式是怎么写的

### 1.1 五层结构

| 层 | 载体 | 内容 | 谁写 |
|---|---|---|---|
| 首帧层 | `boot-theme.ts` 注入 `<head>` 内联 CSS | `color-scheme`、`body` 底色（浅 `#fff` / 深 `#151517`）、字号与字体变量的初值 | 宿主，脚本执行前 |
| 原始色层 | `design-platform.css` 的 `body` | `--dsw-static-{neutral,blue,deepseek,green,amber,red,violet,neutral-bluish}-*` 完整色阶 | 宿主 |
| 语义别名层 | 同上 | `--dsw-alias-{bg,border,brand,label,state,markdown,scrollbar,toast,tooltip}-*` | 宿主 |
| 场景层 | 同上 | `--dsw-specific-{sidebar-fill,nav-item-active,menu,selector,tip,input-major,sidebar-glass-*}` | 宿主 |
| 组件层 | 各 client 包的 `*.module.css` | 只吃上面三层的变量 | 各包作者 |

暗色**不是滤镜**：`body[data-ds-dark-theme]` 会把原始色层和别名层整组重绑一遍，等于两套独立设计的调色板。darwin 上还额外提供 `--dsw-specific-sidebar-glass-*` / `-tint` / `-wash`，配 `backdrop-filter: blur(40px) saturate(150%)` 做 macOS 毛玻璃侧栏。

全局只统一了这几样东西，且都是变量：

```css
--ds-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
--ds-transition-duration: 0.2s;      /* -fast: 0.1s   -slow: 0.3s */
--dsw-radius-xs/sm/md/lg/xl/panel: 4/8/12/16/20/28px;
--dsh-hairline-width: max(1, floor(0.5 * dpr)) / dpr;
```

`--dsh-hairline-width` 由 `dsh-client-ui-theme/src/client/styles.ts` 的 `installThemeStyles(ctx)` 在 `ctx.effect` 里写进 `documentElement`，并监听 DPR 变化。**这是官方自己「运行时写全局变量」的先例**，插件做同类事情不算越界，但要照抄它的写法：`ctx.effect` 内注册，返回函数里恢复上一个值。

### 1.2 主题是怎么生效的

`dsh-client-ui-layout/src/client/theme-presenter.ts` 的 `apply(snapshot)` 只做四件事：

1. `html.style.colorScheme`；
2. `html[data-ds-theme-source]`；
3. `body[data-ds-dark-theme]`；
4. 把 `active.tokens` 逐个 `body.style.setProperty()`（写之前先撤销上一轮写的）。

**它不修改任何宿主 CSS。** 所以「换肤」在 DSH 里 = 换一组内联 CSS 变量。

### 1.3 对设计的三条推论

- 皮肤天然可以只换变量就换骨相，但要换得好看，必须给出整套设计过的新色阶，不能拿原值调明度。
- 颜色没有硬编码逃生门，每一对 token 都必须 light/dark 同时给出（`overrideTokens` 对裸字符串直接抛 `TypeError`）。
- 首帧不闪是硬指标（`boot-theme.ts` 的存在就是为了它），任何「挂载后再涂色」的做法都会被看见。

---

## 2. 扩展点，以及一条必须承认的硬限制

### 2.1 只有三条可插缝

| API | 签名 | 用途 |
|---|---|---|
| `ctx.theme.register` | `(def: ThemeDefinition) => () => void` | 注册主题；`ThemeDefinition = { id, colorScheme, tokens: Record<string,string>, icons? }`；`'system'` 不可注册，重复 id 抛错 |
| `ctx.theme.overrideTokens` | `(source: string, tokens: Record<string, { light: string; dark: string }>) => () => void` | 分层叠加覆盖；后注册层按 token 覆盖；同一 `source` 再次调用替换整层 |
| `ThemeDefinition.icons` | `IconReplacements` | 替换产品图标为完整 SVG；可多色、可用 `currentColor` 与 `--dsw-*`；禁 `<style>/<script>`；元素 id 必须以 `<symbol id>-` 为前缀 |

其余出口：`setTheme(id)`、`setFontSize(role, px)`、`setFontFamily(role, value)` —— 唯一写入入口，且都走 Host settings；`theme/change` 事件（`mode: emit`）用于订阅快照。

### 2.2 硬限制：动效没有 token

对 `@deepseek-ai/dsh-client-*` 下 513 个 `.css/.tsx` 的静态统计：

| 指标 | 数值 |
|---|---|
| `transition` 声明 | 125 处 |
| 引用 `var(--ds-ease-in-out)` | 46 处，分布在 **9 个文件** |
| 引用 `var(--ds-transition-duration*)` | 13 处，分布在 **5 个文件** |
| 自带 `prefers-reduced-motion` 分支 | 43 个文件 |
| 使用 `will-change` | 2 个文件 |

结论很硬：

> **「改一个变量重塑全站缓动」是假的。** 绝大多数组件的过渡是写死的 `0.15s ease` 之类，改 `--ds-ease-in-out` 只能波及 9 个文件。

要「动画反馈强烈」，就必须放弃「一个皮肤文件搞定一切」的幻想，接受下面这条架构分层。

---

## 3. 三层架构：哪些能做、哪些不能

| 层 | 手段 | 能力上限 | 版本风险 |
|---|---|---|---|
| **L1 纯 token** | `ctx.theme.overrideTokens` | 颜色、字体、圆角、阴影、滚动条、毛玻璃的全部骨相 | **零**（只要 token 名不删） |
| **L2 全局变量微调** | `ctx.effect` 内写 `documentElement` / `body` 的变量，照抄 `installThemeStyles` 的写法 | 重定 `--ds-*` 共享变量、字号阶梯、发丝线策略 | **低**（只碰宿主已暴露为变量的东西） |
| **L3 自有 DOM 强交互** | slot 里渲染自己的 React 组件 + WAAPI | 任何你想要的动效 | **零**（DOM 是自己的） |

### 3.1 市场实测：520 个主题插件，其实只有三种做法

证据来源：dshmarket 注册表快照（总 14,730 个插件，`theme` 类 520 个），取下载量最高的两个拆包读**构建产物源码**（不是读 README 的自述）。

| 插件 | 下载 | 实际做法 | 源码证据 |
|---|---|---|---|
| dsh-claude-style | 51,962 | **零 token 调用，纯 CSS 覆盖 + DOM 补丁** | 自建 style registry：`ensureStyle({ id, text, packageName, pluginCss })` → `<style>` 进 head、引用计数、卸载即 `remove()`；全文 90 处 `querySelectorAll`、213 处 `setAttribute`；`MutationObserver` 做批处理 |
| dsh-dream-skin | 23,601 | **token API 为主 + 自持 CSS 为辅** | `ctx.theme.register(registration)`、`ctx.theme.overrideTokens(COMBINED_OVERRIDE_SOURCE, overrides)`（先比 signature 再重注册）；`<style>` 节点写玻璃质感 CSS；`ctx.slots.inject('settings.section.icon', cb)` 后 `register({ name, id }, Component)` |

拆出来两个硬结论：

1. **市场里不存在「整套组件接管」这种形态。** 最激进的 claude-style 也只是逐个 DOM 节点打补丁 —— 代价写在它自己的仓库里：483KB 的 `CHANGELOG.md`，一半是跟随宿主类名/结构变化的重修。
2. **主题类里占比最大的不是配色，是壁纸**：520 个里 148 个、top30 里 13 个是背景/壁纸类。原因不是架构最优，而是它是最容易让用户一眼看出「不一样」的层。

### 3.2 但「覆盖组件」确实有官方通道，只是白名单制

`docs/subsystems/slots.zh.md` 明确：slot 的 cardinality 分 `single` / `list` / `keyed` / `chain` / `hoc`，且——

- 「复用已有 cell 表示**有意替换**其展示。」
- 「将 `single` 和已有 occupant 的 keyed cell 视为**替换点**。」
- hoc 层「不渲染 `children` 的层**替换其内部的全部内容**」。

所以你说的「覆盖一套组件」在 DSH 里是成立的，但形态不是「接管整棵树」，而是：**在宿主声明过的位置上，用 `priority` 更小的注册顶掉原 occupant，或用不带 `children` 的 hoc 层包掉内容**。代价是只能停在已声明的位置、需要 `import type` 做声明合并，且要自己承担宿主改版时的失效。

可查的目录有两处：`dsh-cordis-client-runner/src/client/slot-catalog.ts`（368KB 生成文件，含每个 key 的 cardinality、occupant、替换风险），运行时用 `cordis_inspect what:"client"` 查实时树。

### 3.3 因此路线修正为四层

| 层 | 手段 | 用不用 |
|---|---|---|
| L1 token | `overrideTokens` | **主力**。market 里 dream-skin / zhuoer / bloom 都是这条 |
| L2 自持 `<style>` | 属性/结构选择器覆盖宿主 | **限量**：≤5 条，且每条注明「宿主升版后如何自检失效」 |
| L2.5 组件替换 | `single`/`keyed` 同 id 更低 priority；`hoc` 不渲染 children | **只在我们真的能做得更好的一两处**（如 composer 状态带） |
| L3 自有组件 | slot 里自己的 React + WAAPI | **动效签名全部落这里**，零风险 |

风险不来自「改宿主样式」这个动作本身，而来自**选择器是否绑到哈希类名**。市场里活得久的覆盖，用的是 `[data-slot]`、`[role]`、`aria-*` 这类语义锚点，而不是 `.sidebar_a3f2`。

### 明令禁止的做法（会把插件和某个 DSH 补丁版本绑死）

- 覆盖 CSS Module 的哈希类名（`.sidebar_a3f2` 这种），版本一升全废。
- `document.body.appendChild` 一个第二应用，或替换 app root。
- 读别的插件的 DOM / 样式表去「推测」位置。
- 直接 `require('@deepseek-ai/dsh-client-ui-primitives')`。`dsh.client.inject` 里的**字符串**只用于排序激活，是允许的；`require` 它是不允许的。

### 因此，「强反馈」的落点只能是插件自己的 DOM

宿主那个发送按钮的按下反馈，你改不了 —— 它没有暴露任何状态属性，类名是哈希的。所以本方案的签名交互**寄生在插件自己拥有的一个组件**上：composer 下方的一条「墨光状态带」。它既是演示，也是真正可用的东西。

---

## 4. 设计简报

**问题陈述**：长时间盯对话流的人，需要在 3 秒内分辨「哪里是新的 / 哪里在跑 / 哪里可以按」，且连续两小时不累。

**HMW**：
- 如何在不加阴影的前提下，让层级一眼可辨？
- 如何让「正在运行」这件事被感知到，但不打断阅读？
- 如何让按压反馈「有手感」，却不靠放大缩小和弹性过冲？

**目标用户 + 首要任务**：每天用 4 小时以上的重度用户；首要任务是在长会话里追踪状态与产出，而不是欣赏界面。

**视觉语言命题**：一张印在暖色纸上的技术手册 —— 结构由发丝线和字阶承担，唯一的「光」来自一枚朱砂色的印章在按下时擦过。

**设计原则（写成取舍）**：

1. **描边优先于阴影** —— 阴影只留给真正浮起的层（菜单、弹窗、toast），其余全部靠 0.5px 发丝线 + 背景色阶差。
2. **反馈短而硬，位移长而软** —— 按压 90–140ms 一次到位、无过冲；面板进出 220–300ms 带惯性。
3. **框架静默，内容饱和** —— 侧栏、工具栏降饱和降对比，正文区对比度拉满。
4. **只有一个签名元素** —— 全局只允许一处「会呼吸」的光效；其余动效一律功能性的。
5. **宁可少动，不可慢动** —— 任何一次交互动效超过 300ms 就是 bug。

**性格滑杆定位**：温度偏暖（暖中性灰，无蓝调）；密度偏高（信息密度接近 IDE）；动效性格机械（steps 阶梯，而非 spring 弹性）；装饰度极低（无渐变背景、无插画）。

**成功标准（可验证）**：

- 正文对比度 ≥ WCAG AA（暗色下 label-primary on bg-base ≥ 7:1）。
- 键盘焦点在任何背景上都可见（`outline` 不被 `overflow:hidden` 吃掉）。
- `prefers-reduced-motion: reduce` 下仍有明确反馈（颜色 / 描边瞬时切换），不是关掉拉倒。
- `prefers-reduced-transparency: reduce` 下毛玻璃退化为实色 90% 填充。
- 1000 条消息的对话流滚动不掉帧。
- 首帧不闪白、不闪暗。

**反目标**：不是紫蓝渐变的「AI 味」；不是满屏 `box-shadow` 泛光；不是每个元素进场都弹一下；不是玻璃拟态的通用模板。

---

## 5. 三个方向（保留对比，便于后续回看）

| 维度 | A 纸与墨 | B 极光玻璃 | C 工程仪表 |
|---|---|---|---|
| 概念 | 暖白纸面上的墨，印刷品秩序 | 深空底色上的低饱和极光与玻璃 | 等宽、高对比、状态灯、刻度网格 |
| 底色 | `#F5F2EA` / `#14120F` | `#0B0D10` / `#111318` | `#0A0A0A` / `#0F0F0F` |
| 主色 | 朱砂 `#B23A2E` | 极光青 `#3FD8C8` / 紫 `#7C6BF5` | 荧光绿 `#7CE38B` / 琥珀 `#FFB454` |
| 动效性格 | 干燥机械咔哒，90–140ms，位移 1–2px | 弹簧拖尾、指针光斑、渐变呼吸 | `steps()` 扫描、打字机光标、状态灯逐格亮 |
| 独特性 | ★★★☆ | ★★★★★ | ★★★★ |
| 可读性 | ★★★★★ | ★★★☆ | ★★★ |
| 性能 | ★★★★★ | ★★☆ | ★★★★★ |
| 维护性 | ★★★★★ | ★★★ | ★★★★ |
| 主要风险 | 暗色版容易显脏 | 大面积模糊 + 渐变动画是掉帧重灾区 | 气质窄，长文阅读偏冷 |

**推荐：A 的骨架 + C 的反馈节奏 + 只保留一处 B 的光** —— 即本文的「墨光」。理由：这个平台上最容易显廉价的是 `cubic-bezier` 的软过冲和大面积泛光；最容易显高级的是克制的描边与短促的机械反馈。

---

## 6. 墨光 · 令牌表（light / dark 成对，全部待实测校准）

### 6.1 画布与层级

| Token | Light | Dark | 说明 |
|---|---|---|---|
| `--dsw-alias-bg-base` | `#F7F4EE` | `#121110` | 纸 / 炭墨 |
| `--dsw-alias-bg-layer-1` | `#FDFBF6` | `#171614` | 主内容面 |
| `--dsw-alias-bg-layer-2` | `#F2EEE6` | `#1D1B18` | 侧栏、次级面板 |
| `--dsw-alias-bg-layer-3` | `#E9E3D8` | `#242119` | 悬浮块、代码块底 |
| `--dsw-alias-bg-overlay` | `rgba(26,23,19,0.38)` | `rgba(10,9,8,0.62)` | 遮罩 |

### 6.2 描边（层级的主要承担者）

| Token | Light | Dark |
|---|---|---|
| `--dsw-alias-border-l1` | `#E1DACD` | `#2A2723` |
| `--dsw-alias-border-l2` | `#D2C9B8` | `#35312B` |
| `--dsw-alias-border-l3` | `#BFB4A0` | `#453F36` |
| `--dsw-alias-border-l4` | `#9E9280` | `#5A5245` |

### 6.3 文字

| Token | Light | Dark |
|---|---|---|
| `--dsw-alias-label-primary` | `#1A1713` | `#EDE8DF` |
| `--dsw-alias-label-secondary` | `#5C554A` | `#A39C8F` |

### 6.4 品牌与状态

| Token | Light | Dark |
|---|---|---|
| `--dsw-alias-brand-primary` | `#A83A2A` | `#E0664A` |
| `--dsw-alias-state-success-primary` | `#3F6B32` | `#7FA86B` |
| `--dsw-alias-state-warn-primary` | `#8A6114` | `#D9A441` |
| `--dsw-alias-state-error-primary` | `#A3312A` | `#D9564B` |
| `--dsw-alias-state-idle-primary` | `#7A736A` | `#7A8590` |

### 6.5 场景层（侧栏 / 菜单 / 输入）

| Token | Light | Dark |
|---|---|---|
| `--dsw-specific-sidebar-fill` | `#F2EEE6` | `#171614` |
| `--dsw-specific-nav-item-active` | `#E9E3D8` | `#242119` |
| `--dsw-specific-input-major` | `#FDFBF6` | `#1D1B18` |
| `--dsw-specific-tip` | `#EDE7DA` | `#2A2723` |

> **未完成项**：`--dsw-alias-markdown-*`、`scrollbar-*`、`toast`、`tooltip`、`--dsw-specific-menu/selector` 尚未逐项定值 —— 需要先拿到它们在 `design-platform.css` 里的现有取值再决定是否动，**不做无依据的猜测**。这是横向铺开阶段的工作。

---

## 7. 动效规范

### 7.1 时长与缓动（只有这四档，不许出现第五档）

| 档位 | 时长 | 缓动 | 用途 |
|---|---|---|---|
| 反馈 `instant` | 90ms | `cubic-bezier(0.2, 0, 0, 1)` | 按压、切换、勾选、悬停 |
| 退场 `exit` | 140ms | `cubic-bezier(0.4, 0, 1, 1)` | 元素消失、折叠 |
| 空间 `move` | 220ms | `cubic-bezier(0.2, 0, 0, 1)` | 位移、展开、滚动定位 |
| 面板 `panel` | 300ms | `cubic-bezier(0.16, 1, 0.3, 1)` | 抽屉、弹窗、侧栏列宽 |

装饰性循环动画另计：唯一允许的是签名元素的「呼吸」，4s 一轮 `ease-in-out`，且仅在 idle 状态播放。

### 7.2 阶梯化：为什么用 `steps()` 而不是 spring

`steps(3, end)` 让状态变化「逐格点亮」而不是平滑插值。它同时给出三样东西：

- 硬件感（仪表、继电器）；
- 更强的**时间感知**（人眼对离散跳变的时间分辨率比对连续插值高）；
- 天然的低成本（离散帧更少，合成器压力更小）。

这是「反馈强烈」的来源，而不是放大 + 回弹。

### 7.3 三条硬纪律

1. **只动 `transform` / `opacity`。** 要动颜色就走 CSS 变量过渡，且不在滚动容器内动 `filter` / 大面积 `backdrop-filter`。
2. **`will-change` 必须有生命周期。** 交互开始前加，结束（`animation.finished`）后删。全库只有 2 个文件敢用，说明宿主很克制；你常驻就会吃显存并可能让整层提级。
3. **`prefers-reduced-motion` 是「换一种」不是「关掉」。** 位移归零、循环停住，但颜色与描边变化保留 —— 宿主的 43 个文件已经这么做了，你不做就低于它的无障碍基线。

> 关于 `will-change`：**本方案一处都不用**。WAAPI 的 `transform` / `opacity` 动画由浏览器自动走合成器，不需要声明；只有长时间运行的 CSS 过渡（比如跟随指针的光斑）才需要按需加、结束即删。所以 7.3 第 2 条在本方案里的执行结果是「零处常驻声明」。

---

## 8. 竖切片：四个文件的完整代码

目录结构：

```
dsh-theme-ink-light/
├── package.json
├── cordis.patch.yml
├── index.js            # Host 半部（空实现）
├── client.js           # Client 半部：令牌注册 + 状态带组件
└── DESIGN.md           # 本文
```

### 8.1 `package.json` — 声明 bundle 与 browser 半部

```json
{
  "name": "@local/ink-light",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./index.js",
    "./client": "./client.js"
  },
  "files": ["index.js", "client.js", "cordis.patch.yml", "DESIGN.md"],
  "engines": { "dsh": ">=0" },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": {
      "platform": "web",
      "immediately": true,
      "inject": [
        "@deepseek-ai/dsh-client-ui-theme",
        "@deepseek-ai/dsh-client-ui-conversation"
      ]
    }
  }
}
```

`dsh.client.inject` 里的两个包名**只用于排序激活**（确保主题服务与我们挂载的 slot 先就绪），不产生 `require`。

### 8.2 `cordis.patch.yml` — 进层栈的唯一入口

```yaml
- insert:
    - id: ink-light
      name: '@local/ink-light'
```

### 8.3 `index.js` — Host 半部

```js
/** Host half of the ink-light theme bundle; the Client module owns tokens and rendering. */
export function apply() {}
```

### 8.4 `client.js` — 核心：令牌注册 + 状态带

```js
window.__ModuleLoader__.load({
  id: '@local/ink-light',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /* ---------- L1：令牌层 ---------- */
    /* 每一对都必须 light/dark 成对，裸字符串会被 overrideTokens 抛 TypeError。 */
    const TOKENS = {
      '--dsw-alias-bg-base':        { light: '#F7F4EE', dark: '#121110' },
      '--dsw-alias-bg-layer-1':     { light: '#FDFBF6', dark: '#171614' },
      '--dsw-alias-bg-layer-2':     { light: '#F2EEE6', dark: '#1D1B18' },
      '--dsw-alias-bg-layer-3':     { light: '#E9E3D8', dark: '#242119' },
      '--dsw-alias-border-l1':      { light: '#E1DACD', dark: '#2A2723' },
      '--dsw-alias-border-l2':      { light: '#D2C9B8', dark: '#35312B' },
      '--dsw-alias-border-l3':      { light: '#BFB4A0', dark: '#453F36' },
      '--dsw-alias-border-l4':      { light: '#9E9280', dark: '#5A5245' },
      '--dsw-alias-label-primary':  { light: '#1A1713', dark: '#EDE8DF' },
      '--dsw-alias-label-secondary':{ light: '#5C554A', dark: '#A39C8F' },
      '--dsw-alias-brand-primary':  { light: '#A83A2A', dark: '#E0664A' },
      '--dsw-alias-state-success-primary': { light: '#3F6B32', dark: '#7FA86B' },
      '--dsw-alias-state-warn-primary':    { light: '#8A6114', dark: '#D9A441' },
      '--dsw-alias-state-error-primary':   { light: '#A3312A', dark: '#D9564B' },
      '--dsw-alias-state-idle-primary':    { light: '#7A736A', dark: '#7A8590' },
      '--dsw-specific-sidebar-fill':     { light: '#F2EEE6', dark: '#171614' },
      '--dsw-specific-nav-item-active':  { light: '#E9E3D8', dark: '#242119' },
      '--dsw-specific-input-major':      { light: '#FDFBF6', dark: '#1D1B18' },
    };

    /* ---------- L3：自有组件的样式（组件内联 <style>，卸载即消失） ---------- */
    const CSS = `
[data-ink-ribbon] {
  --ink-hair: var(--dsh-hairline-width, 0.5px);
  display: flex;
  align-items: center;
  gap: 10px;
  height: 22px;
  padding: 0 10px;
  margin: 6px auto 0;
  max-width: 620px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  letter-spacing: 0.04em;
  user-select: none;
}
[data-ink-ribbon] .ink-rail {
  display: flex;
  gap: 3px;
}
[data-ink-ribbon] .ink-cell {
  width: 3px;
  height: 11px;
  background: var(--dsw-alias-border-l3);
  opacity: 0.55;
}
[data-ink-ribbon][data-phase="running"] .ink-cell {
  background: var(--dsw-alias-brand-primary);
}
[data-ink-ribbon][data-phase="error"] .ink-cell {
  background: var(--dsw-alias-state-error-primary);
}
[data-ink-ribbon] .ink-label {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}
/* 签名元素：一枚会擦过的朱砂光，只在按下瞬间出现 */
[data-ink-btn] {
  position: relative;
  overflow: hidden;
  padding: 3px 9px;
  color: var(--dsw-alias-label-secondary);
  background: transparent;
  border: var(--ink-hair) solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-xs, 4px);
  font: inherit;
  cursor: pointer;
  transition: color 90ms cubic-bezier(0.2, 0, 0, 1),
              border-color 90ms cubic-bezier(0.2, 0, 0, 1);
}
[data-ink-btn] .ink-sweep {
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg,
    transparent 0%,
    var(--dsw-alias-brand-primary) 50%,
    transparent 100%);
  opacity: 0;
  transform: translateX(-100%);
  pointer-events: none;
}
[data-ink-btn]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
@media (prefers-reduced-motion: reduce) {
  [data-ink-btn] { transition: none; }
}
`;

    const REDUCE = () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const PHASES = ['idle', 'running', 'error'];
    const LABELS = { idle: '就绪', running: '运行中', error: '中断' };

    function InkRibbon() {
      const [phase, setPhase] = React.useState('idle');
      const railRef = React.useRef(null);
      const btnRef = React.useRef(null);

      /* 状态跃迁：阶梯点亮，每格延迟 40ms，90ms 内到位 */
      React.useEffect(() => {
        const rail = railRef.current;
        if (!rail) return;
        const cells = Array.from(rail.children);
        const reduced = REDUCE();
        const anims = cells.map((cell, i) =>
          cell.animate(
            [{ opacity: 0.2 }, { opacity: 1 }],
            {
              duration: reduced ? 1 : 90,
              delay: reduced ? 0 : i * 40,
              easing: 'steps(2, end)',
              fill: 'both',
            },
          ),
        );
        return () => anims.forEach((a) => a.cancel());
      }, [phase]);

      /* 签名动效：只动 transform / opacity；监听器与动画在 cleanup 里收回 */
      React.useEffect(() => {
        const btn = btnRef.current;
        const sweep = btn && btn.querySelector('.ink-sweep');
        if (!btn || !sweep || REDUCE()) return;
        let anim = null;
        const onDown = () => {
          anim?.cancel();
          anim = sweep.animate(
            [
              { transform: 'translateX(-100%)', opacity: 0 },
              { transform: 'translateX(-40%)', opacity: 0.85, offset: 0.4 },
              { transform: 'translateX(100%)', opacity: 0 },
            ],
            { duration: 260, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
          );
          btn.animate(
            [{ opacity: 0.72 }, { opacity: 1 }],
            { duration: 120, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
          );
        };
        btn.addEventListener('pointerdown', onDown);
        return () => {
          btn.removeEventListener('pointerdown', onDown);
          anim?.cancel();
        };
      }, []);

      const cells = React.useMemo(
        () =>
          Array.from({ length: 12 }, (_, i) =>
            h('span', { className: 'ink-cell', key: i }),
          ),
        [],
      );

      return h(
        'div',
        { 'data-ink-ribbon': '', 'data-phase': phase },
        h('style', { key: 'css' }, CSS),
        h('span', { key: 'rail', className: 'ink-rail', ref: railRef }, cells),
        h('span', { key: 'label', className: 'ink-label' }, LABELS[phase]),
        h(
          'button',
          {
            key: 'btn',
            type: 'button',
            ref: btnRef,
            'data-ink-btn': '',
            'aria-label': '切换演示状态',
            onClick: () =>
              setPhase((p) => PHASES[(PHASES.indexOf(p) + 1) % PHASES.length]),
          },
          h('span', { key: 'sweep', className: 'ink-sweep' }),
          'demo',
        ),
      );
    }

    /* ---------- 工厂：禁止副作用 ---------- */
    return {
      inject: ['slots', 'theme'],
      apply(ctx) {
        /* L1：令牌层。卸载时 disposer 自动归还覆盖层。 */
        ctx.effect(() =>
          ctx.theme.overrideTokens('ink-light', TOKENS),
        );

        /* L3：挂到 composer 下方的 dock 槽位 */
        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'ink-light-ribbon',
              order: 20,
            },
            InkRibbon,
          ),
        );
      },
    };
  },
});
```

> 说明：扫光用真实子元素 `<span class="ink-sweep">` 承载，不用 `::after` 伪元素 —— Web Animations 对伪元素只有 `element.animate(frames, { pseudoElement: ... })` 一条路径，各浏览器版本支持不一致；用真实元素处处可跑，代价只是一个空 span。

### 8.5 这段代码分别在验证什么

| 代码块 | 验证目标 | 风险 |
|---|---|---|
| `TOKENS` + `overrideTokens` | L1 能否把 18 个 token 同时改写且明暗切换不闪 | 若宿主某些别名是从 `--dsw-static-*` 派生而非硬编码，需额外覆盖原始色阶 |
| `ctx.slots.inject` + `register` | dock 槽位是否真的分配了高度、是否随插槽塌陷自动清理 | 槽位名与 props 需在 `Slots.listSubTree` 里确认（本机不可用，未验证） |
| `<style>` 作为 React 元素 | 组件级样式能否随卸载消失 | 若同一组件被多实例渲染，`<style>` 会重复注入（应提到 `ctx.effect` 里只注入一次） |
| `steps(2, end)` 阶梯点亮 | 机械感是否真的比 smooth 更强 | 需要人眼实测，这是唯一无法靠读代码得出的判断 |
| `prefers-reduced-motion` 分支 | 无障碍基线是否守住 | 43 个宿主文件已做，我们只是对齐 |

---

## 9. 性能预算与验收清单

### 9.1 预算

| 项 | 预算 | 测量方式 |
|---|---|---|
| 单次交互动效时长 | ≤ 300ms（反馈 ≤ 140ms） | 代码审查 |
| 动画属性 | 仅 `transform` / `opacity` / 颜色变量 | 代码审查 |
| 常驻 `will-change` | 0 处 | 代码审查 |
| 大面积 `backdrop-filter` | 仅侧栏 / 菜单等固定层 | 目视 + DevTools |
| 首帧闪变 | 0 次 | 冷启动录屏截帧 |
| 长列表滚动 | 无掉帧（≥ 55fps） | DevTools Performance |
| 令牌覆盖数 | 起步 18，目标 60+ | `exportInspectTokens()` 对照 |

### 9.2 验收清单（安装后逐条过）

- [ ] 冷启动无白闪（浅色）/ 无暗闪（暗色）
- [ ] 手动切 light / dark / system 三态，无过渡残影
- [ ] 侧栏折叠展开，列宽缓动无拖尾（对照宿主 `[data-animating]` 的做法）
- [ ] 键盘 Tab 走一遍，焦点环在所有背景上可见
- [ ] 系统开启「减弱动态效果」后，状态带仍能分辨状态变化
- [ ] 系统开启「减弱透明度」后，毛玻璃区域退化为实色
- [ ] 1000 条消息滚动，Performance 面板无 long task > 50ms
- [ ] 卸载插件后，body 无残留内联变量、无残留 `<style>`

---

## 10. 未验证事项（诚实清单）

1. ~~`conversation.composer.dock` 是否存在~~ —— **已确认存在**：`docs/subsystems/slots.zh.md` 的 Conversation 层级树里明确列在 `conversation.composer.bar` 之下。仍未确认的是它的 **owner props 形状**，需装上去后看实时树。
2. Client 半部的 `inject` 服务键名是否为 `'theme'` —— 主题包自身用的是 `['slots','locale','remote','configForms']` 且直接调 `ctx.theme`，说明服务键很可能是 `'theme'`，但**未确认**。
3. `overrideTokens` 的 `source` 字符串是否需要全局唯一、是否与主题 id 冲突 —— 从 README 推断为「同 source 替换整层」，**未实测**。
4. 18 个 token 覆盖后，暗色对比度是否仍达 AA —— 需要装上去用取色器量。
5. ~~`::after` 伪元素的 WAAPI 支持~~ —— 已规避：改用真实 `<span class="ink-sweep">` 子元素。
6. `--dsw-static-*` 是否被别名层以 `var()` 引用 —— 若是，则覆盖别名不够，需同时覆盖原始色阶。
7. 每个可替换 slot 的**实际 occupant 与 priority 现值** —— 需用 `cordis_inspect what:"client"` 查实时树，或在 `slot-catalog.ts` 里按 key 检索。

---

## 11. 下一步（按成本从低到高）

1. **把伪元素扫光改成真实子元素**，让签名动效确定可跑（10 分钟）。
2. **横向铺开 token**：读 `design-platform.css` 全量别名，补齐 `markdown-*` / `scrollbar-*` / `toast` / `tooltip` / `menu` / `selector` 的墨光取值。
3. **装到 `~/.dsh/profiles/web` 实测**：录冷启动、切明暗、滚动 1000 条，拿到真实帧率与对比度数字。
4. 通过后再谈 L2：是否值得重定 `--ds-transition-duration`（受益面只有 5 个文件，可能不值得 —— 这需要实测再决定，不做先验判断）。
