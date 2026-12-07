# dsh-theme-ink-light

DeepSeek Harness Web 客户端的主题与质感插件。视觉方向是「玻璃与光 × 纸与墨」：暖纸底承载阅读区，玻璃与冷光只留给少数交互容器。

当前处于 v0.1 竖切片阶段：令牌层与槽位链路已在真机跑通，GPU 样式层尚在验证。

## 它做了什么

1. **令牌层**：通过 `ctx.theme.overrideTokens()` 注册 23 对 light/dark 令牌（17 个别名令牌 + 6 个结构面），跟随系统明暗切换，不写宿主选择器、不碰宿主 DOM。
2. **光学层**：两个 `position: fixed` 的只读叠层（`feTurbulence` 颗粒 + 径向暗角），`pointer-events: none`、`contain: strict`；`prefers-reduced-motion` 与 `prefers-reduced-transparency` 下自动退化。
3. **渲染层自检条**：注册到 `conversation.composer.dock`，显示当前样式层是 CSS 还是 WebGPU，并输出一次性的 `navigator.gpu.requestAdapter()` 探测结果。它同时是后续 GPU 渲染层的挂载锚点。

## 目录

```
plugin/            npm 包体（无构建步骤，手写 __ModuleLoader__ 模块）
  package.json     dsh.bundle.patch + dsh.client 声明
  cordis.patch.yml 把插件条目插进 profile 的 cordis tree
  index.js         Host 侧空实现，仅用于让浏览器半部被加载
  client.js        客户端半部：令牌、样式、槽位组件
design/            双钻过程文档：发现 → 简报 → 方向 → 交付规格
tools/             验证脚本（CDP 截图与断言、方向板、探针页）
```

## 安装

```sh
dsh plugin --profile web add /path/to/this/repo/plugin
```

本地开发时 pnpm 会装成软链，改源码即改包体。装完需要重启 `dsh web`：启动时读一次 profile（`cordis.yml` 由 patches 合成），运行中不监听变更。

## 开发

没有构建步骤。`client.js` 是一个手写的模块工厂：

```js
window.__ModuleLoader__.load({ id: "dsh-theme-ink-light", factory: (require) => { ... } })
```

改完刷新页面即可见效——服务端按磁盘内容打包，不缓存模块内容。

自检：

```sh
node --check plugin/client.js
```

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
