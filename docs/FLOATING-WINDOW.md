# 独立浮窗功能方案

状态：架构方案，尚未作为正式插件交付。侧栏改动可以独立发布，主题包不包含浮窗进程、认证或窗口控制代码。

## 项目边界

建议新建独立项目 `dsh-floating-window`，提供 DSH 插件和可选的 macOS 配套应用；两者独立于 `dsh-theme-siji` 安装、升级与卸载。Safari 用户通过配套应用获得系统置顶窗口，支持 Document PiP 的浏览器可直接打开浏览器浮窗。

浮窗自己的入口放在侧栏操作插槽或独立命令中，不放进「四时」菜单。未安装任何第三方主题时也应完整工作。紧凑会话读取普通 DSH 主题令牌；四时只作为已有主题自然着色，不导入四时内部文件、不读 `siji.season`、不查找主题 DOM 或依赖其着色器。

```text
dsh-floating-window/
  packages/
    plugin/          DSH 操作入口、能力检测、紧凑客户端入口
    core/            窗口状态、Host/会话目标、草稿归属、连接恢复
    compact-ui/      标题、会话选择、消息、输入、停止、返回主窗口
    adapter-pip/     Document PiP 窗口与关闭事件
  apps/
    macos/           NSPanel + WKWebView、窗口恢复和 URL 打开
```

这里的 core 与窗口 adapter 接口属于新插件自己的设计，不是已经存在的 DSH API。主题不依赖上述任何模块。

## 平台适配

| 入口                       | 实现                                                                      | 生命周期与限制                                             |
| -------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Safari / macOS             | 配套应用 NSPanel 的 floating 层级，内嵌 WKWebView                         | 可跨应用使用；需安装配套应用并在其中连接 Host              |
| 支持 Document PiP 的浏览器 | 用户点击后 `documentPictureInPicture.requestWindow()`，加载同源紧凑客户端 | 需安全上下文；尺寸由浏览器约束；发起页面关闭时浮窗也会关闭 |
| DSH 桌面客户端             | 同一 macOS 配套应用；未来可接正式桌面窗口 API                             | 当前 bridge 未提供通用的置顶窗口能力                       |
| 其余环境                   | 打开独立普通窗口，并准确标注不保证置顶                                    | 不用视频 PiP 模拟输入界面                                  |

Safari 网页本身不能把任意 HTML 窗口设为系统级置顶。NSPanel 是其主要实现。配套应用复用已运行的 DSH Host，不启动第二份 DSH 后端；关闭浮窗释放客户端连接，不终止 Host 正在执行的任务。

## 紧凑客户端接入

初始建议 420×620，可缩放，按实际视口自适应。保留标题、会话切换、消息和流式回答、编辑器、必要的模型/权限操作、停止与回主窗口入口；完整侧栏和其他面板默认收起。不要把主页面的 React 根、编辑器或 canvas 直接搬到另一个 document。

先为独立入口完成 DSH 接入验证：通过宿主可授权的 composition/render face 使用 `conversation.content` 的 embedded 变体，复用会话和提交能力。当前上下文级 `ctx.slots.renderSlot` 只能渲染 root，不能在插件 apply 里直接调用任意子槽位。**获得合法的紧凑入口与子槽位授权是实施的首个依赖项**；若当前公共扩展面不足，应补充最小宿主扩展点，不私自复制会话/编辑器实现，也不把依赖 CSS 隐藏全站的页面作为正式紧凑客户端。

每个窗口持有自己的会话选择和草稿。打开时传入明确的 Host 与 Session 目标；后续主窗口切换会话不强制改变浮窗，浮窗切换也不覆盖主窗口的 `dsh.sessions.current`。这需要接入局部 viewing/controller scope，不能直接复用全局持久化选择器。返回主窗口时才调用公开的 `uiWorkspace.openSession(target)`。

同一个 Session 的任务、消息与流式状态仍由 Host 统一管理。客户端独立订阅，恢复连接后重新同步；一次发送只提交一次，不用跨窗口消息广播重复转发。首版不自动迁移主窗口未发送的草稿；显式转移草稿后才清空来源，并提供失败恢复。

## 认证与窗口协议

WKWebView 的 Cookie/存储不与 Safari 共享。首次在配套应用中使用 DSH 的正常连接授权流程，由 Host 设置自己的会话 Cookie；不读取或复制 Safari Cookie，不将 Host 登录凭据放进 URL。浏览器同源 PiP 使用浏览器已有认证。

配套应用的打开协议只携带 Host origin、Session 标识和短期请求 ID，拒绝非 HTTP(S) URL。首次显式确认并记录可信 Host 后才允许加载；外部链接在默认浏览器打开，已加载页面的导航和消息桥限定为当前可信 origin。请求 ID 只用于去重和回执，不能当认证令牌。原生打开失败时显示安装/重试入口，不能静默再启动 DSH。

单个应用实例按 Host 复用已打开的面板，同一操作连续点击仅聚焦现有窗口；用户可在面板里切换会话。窗口关闭后取消订阅、释放 WebView 与客户端资源，Host 继续运行。原生窗口的位置和尺寸由配套应用保存；浏览器 PiP 不承诺可指定屏幕位置。

## 实施次序与验收

1. 独立项目先验证紧凑 root/render face、局部会话 scope 和真实授权/首次发送，使用 DSH 默认主题。
2. 实现 Safari 优先的 macOS adapter，验证跨应用置顶、编辑器焦点、窗口缩放、连接恢复与关闭清理。
3. 接入 Document PiP adapter，共用同一紧凑客户端；验证发起页面关闭、尺寸限制与不支持时的普通窗口回退。
4. 单独安装/卸载四时主题，确认功能完整；测试主窗口与浮窗同时打开不同会话、同一会话生成中切换、草稿不互相覆盖，以及重复打开不产生额外 Host。

现有证据仅覆盖 Chrome 的 PiP 交互示例、WebKit 的能力检测和 NSPanel 配置的编译/check-only 检查，尚未完成真实 DSH 认证、发送及跨应用原生窗口 E2E。上述接入点验证通过后，才可以将浮窗标为可发布。

参考：[Document PiP](https://developer.chrome.com/docs/web-platform/document-picture-in-picture)、[浏览器兼容数据](https://github.com/mdn/browser-compat-data/blob/main/api/DocumentPictureInPicture.json)、[NSWindow 层级](https://developer.apple.com/documentation/appkit/nswindow/level-swift.property)。
