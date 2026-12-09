# 开发

使用 Bun 1.4.5。离屏 GPU 渲染与浏览器工具需要 Node.js 22.18+；浏览器回归需要 Chrome。

```sh
bun install --frozen-lockfile
bun run dev
```

`src/` 是手写源码，`plugin/` 是提交进仓库的构建产物。开发监听会同时更新预编译着色器和插件，刷新 DSH 页面即可看到变化。根目录是正式安装与打包入口，`plugin/package.json` 保留对旧本地安装路径的兼容。

## 常用命令

```sh
bun run build          # WGSL 快照与 plugin/ 产物
bun run check          # 类型、产物一致性、单元测试、格式
bun run format
bun run render:previews # 从当前着色器重建 assets/ 图标、封面和四季预览
bun run package        # 完整检查后，在 dist/ 创建安装包
```

预览资源用当前 WGSL 的真实离屏输出和生产主题 CSS 组成示例界面，不包含真实账户、工作区或会话。侧栏共用 `tools/host-sidebar.ts` 的宿主结构夹具，加载导出的 SidebarRoot/Rows CSS、默认 280px 几何与生产侧栏材质；首次渲染前需按下方命令导出宿主样式。账户内容仍是占位。渲染中间文件写入 `.cache/`，不提交。封面采用四季并列的材质窗口；单季大图与纯文字海报只作备选，前者无法概括四季，后者无法帮助用户判断安装效果。图标以四格窗和「四时」字样缩减细节，兼顾市场约 96px 的展示尺寸。

## 材质验证

```sh
bun run verify:weather --season all --dpr 2
bun run verify:composer
node tools/render-composer.mjs --width 350 --height 232 --verify
```

这些检查需要可用的 WebGPU adapter：验证预乘 alpha、文字安全区、圆角裁切、固定时刻确定性、春夏动态与秋冬静态。`--benchmark` 选项使用 GPU timestamp，报告单 pass 时间。

## 浏览器布局回归

先在一个终端启动测试服务：

```sh
bun run dev:scroll-test
```

另一个终端执行：

```sh
node tools/run-scroll-regression.mjs
SIJI_TEST_REDUCED=1 node tools/run-scroll-regression.mjs
SIJI_TEST_NATIVE=1 node tools/run-scroll-regression.mjs
```

测试启动独立的 headless Chrome，结束后关闭并清理临时 profile，不操作已登录的 DSH。可通过 `SIJI_TEST_CHROME` 指定 Chrome 可执行文件，通过 `SIJI_LAYOUT_TEST_PORT` 和 `SIJI_TEST_URL` 改端口与测试地址。真实 GPU 模式需要浏览器能访问 WebGPU。

覆盖：首次发送从 hero 切换 active、保留编辑器但重建滚动容器、触底滚动、输入增高、390/1024/1400px 宽度、焦点与选区、会话重挂、统计异步到达、侧栏控件、固定设置面板和 CSS 降级。

Safari 的布局回归使用可选的 Playwright WebKit，不进入发布包：

```sh
npm install --prefix .cache/browser-tools --no-save --package-lock=false playwright@1.65.2
node .cache/browser-tools/node_modules/playwright/cli.js install webkit
node tools/run-webkit-regression.mjs
SIJI_TEST_REDUCED=1 node tools/run-webkit-regression.mjs
```

## 宿主配色与首次发送集成

仅检查色板不能发现宿主按钮仍引用默认蓝色。导出当前 DSH 的真实主题 CSS、组件 CSS 与 ThemePresenter，再用构建后的 `plugin/client.js` 验证计算颜色和布局：

```sh
DSH_INSTALL_DIR='/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh' \
DSH_NODE_EXECUTABLE='/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness' \
bun run verify:tokens
bun run verify:host
SIJI_TEST_WEBKIT=1 bun run verify:host
```

旧版安装包的路径可能少一层 `dsh/`，按实际安装位置调整。导出文件只留在 `.cache/theme-css`；CI 和发布包不携带宿主源码。测试使用隔离页面与主题服务契约替身，调用真实 ThemePresenter 和插件入口；覆盖 Web/macOS 两套选择器、四季明暗、发送箭头对比、首次发送、滚动容器重建、触底和卸载；侧栏覆盖 280/180/56px、抽屉、当前导航/会话、键盘焦点、长标题、账户旁按钮、fixed 设置面板和重挂。业务消息为本地示例，不连接账户。

## 目录

```text
src/client/             季节状态、令牌、控件、表面管理与 WGSL
scripts/                构建、产物校验与打包
tools/                  可重复的材质渲染、预览生成和浏览器回归
plugin/                 预构建客户端、Host 入口与 profile patch
assets/                 当前发布用的位图图标、封面与截图
docs/                   架构约束和发布说明
```
