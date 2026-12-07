# dsh-theme-ink-light

DeepSeek Harness Web 客户端的主题与质感插件。视觉方向是「玻璃与光 × 纸与墨」：暖纸底承载阅读区，玻璃与冷光只留给少数交互容器。

当前处于 v0.1 竖切片阶段：令牌层与槽位链路已在真机跑通，GPU 样式层尚在验证。

## 它做了什么

1. **令牌层**：通过 `ctx.theme.overrideTokens()` 注册 23 对 light/dark 令牌（17 个别名令牌 + 6 个结构面），跟随系统明暗切换，不写宿主选择器、不碰宿主 DOM。
2. **光学层**：两个 `position: fixed` 的只读叠层（`feTurbulence` 颗粒 + 径向暗角），`pointer-events: none`、`contain: strict`；`prefers-reduced-motion` 与 `prefers-reduced-transparency` 下自动退化。
3. **渲染层自检条**：注册到 `conversation.composer.dock`，显示当前样式层是 CSS 还是 WebGPU，并输出一次性的 `navigator.gpu.requestAdapter()` 探测结果。它同时是后续 GPU 渲染层的挂载锚点。

## 目录

```
src/                      TypeScript 源码（唯一手写来源）
  index.ts                Host 半部：空 apply，只为让浏览器半部被加载
  client/
    index.ts              浏览器半部入口：三段独立的 ctx.effect
    tokens.ts             23 对 light/dark 令牌
    styles.ts             自持样式表的装载与摘除
    styles/base.css       全部选择器落在自有 data 属性上
    optics.ts             颗粒 + 暗角叠层，附带能力探测
    gpu.ts                navigator.gpu.requestAdapter() 探测（1.6s 超时）
    band.tsx              composer.dock 里的渲染层自检条
    *.test.ts             令牌表与产物契约测试
scripts/build.ts          构建：src/ → plugin/，把 CJS 产物包进 __ModuleLoader__
types/assets.d.ts         `import css from "./x.css"` 的类型声明
plugin/                   构建产物 + npm 包体（产物要提交）
design/                   双钻过程文档：发现 → 简报 → 方向 → 交付规格
tools/                    验证脚本（CDP 截图与断言、方向板、探针页）
```

## 安装

```sh
dsh plugin --profile web add /path/to/this/repo/plugin
```

本地开发时 pnpm 会装成软链，改源码即改包体。装完需要重启 `dsh web`：启动时读一次 profile（`cordis.yml` 由 patches 合成），运行中不监听变更。

## 开发

源码是 TypeScript，产物是 `plugin/`。宿主把客户端半部当作一个懒 CJS 工厂执行：

```js
window.__ModuleLoader__.load({ id: "dsh-theme-ink-light", factory: (require) => { ... } })
```

工厂里的 `require` 只解析平台种子模块和已注册的客户端包，**第三方依赖一律解析不到**（`missed the module table`）。所以构建做两件事：先用 bun 把源码打成单文件 CJS（`react` 保持 external，由宿主那份实例提供），再把整段包进 `factory`。

```sh
bun install
bun run check      # typecheck → build → test → format:check
bun run build      # 只重建 plugin/client.js 与 plugin/index.js
bun run test       # 令牌表 + 产物契约
```

产物必须提交：插件是软链安装的，装的时候不会跑构建。改完源码记得 `bun run build`，否则线上跑的还是旧产物。刷新页面即生效——服务端按磁盘内容出包，不缓存模块内容；只有新增/移除包条目才需要重启应用（`cordis.yml` 由 patches 在启动时合成）。

`tools/cdp.mjs` 是本地验证工具，依赖一个带 `--remote-debugging-port=9222` 的 Chrome，支持 `shot / eval / console / probe / demo` 五种模式。

## 设计基线

- 设计规格：[design/04-deliver.md](design/04-deliver.md)
- 早期方案（已被 B+A 取代，保留作沿革）：[DESIGN.md](DESIGN.md)

## Roadmap

- composer 交互层做厚：聚焦光标光晕、发送 90ms 压缩回弹、流式呼吸边框、卡片边缘光
- GPU 样式层：adapter 可用则按 `startVgpuEffect` 的生命周期接 WebGPU，否则退 WebGL2
- 令牌覆盖面从 17 个别名扩到 markdown / 工具卡 / 轨迹面板

## 许可

MIT
