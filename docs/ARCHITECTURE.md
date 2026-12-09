# 实现与维护约束

## 季节与令牌

`season.ts` 是季节状态的唯一来源。本地月份映射到春夏秋冬，也可手动锁定；只把选择保存到 `siji.season`。明暗偏好由宿主主题服务管理。`tokens.ts` 提供四季配色、91 对宿主语义令牌及独立的 composer 玻璃配色，状态色跨季不变。发送按钮实际消费 `button-info-fill` / `label-on-color`，不是只有 `brand-primary`；链接、代码标题、选择器和原生侧栏 wash 也必须覆盖各自的语义入口。

## 两张表面，一个 GPU

世界天气与输入卡各持一张 canvas、Surface、Effect，共用 GPU device 和 30fps 帧循环，DPR 上限为 2。两种效果预编译完成后才开始绘制；页面隐藏暂停，减少动态效果时使用固定时刻的静帧并停止指针反射跟随。DOM 重挂时复用画布和上下文。

世界天气挂到 `conversation.content` 下的独立装饰层，与滚动容器和 composer seat 平行。装饰层绝对填满 content padding box，使用 `contain:strict` 和 `overflow:clip` 隔绝滚动溢出；天气 canvas 与 CSS 保底层画到这个边界，覆盖原生 scrollbar gutter 和 2px 外边距，消除右侧空白带。

正文留白中心仍按 `scroll.clientWidth` 及 `clientLeft` 换算，兼容左侧滚动条；composer 坐标相对装饰面原点。**只有独立裁切的绘制层可以使用 content.clientWidth/clientHeight，不能把同样尺寸的画布直接塞进 scroller 或 sticky seat**：这会重新引入横向溢出、触底高度持续增长及抖动。

重挂检测同时比较 content、scroll、seat 和 card。首次发送期间可能只换滚动容器而保留编辑器；漏掉 scroll 会继续测量已脱离 DOM 的视口。ResizeObserver 只调度下一帧同步，不在通知中直接写画布尺寸。

输入卡使用局部坐标，内侧 16px 后 GPU 材质 alpha 为零。真实 DOM 内容的透视由半透明底和 `backdrop-filter` 完成，vgpu 负责凝露、月光倒映、纤维、霜晶与边缘反射；它不直接采样 DOM。CSS 天气层使用 normal 混合，暗色 screen 混合会在 Chromium 中使后方文字绕过玻璃模糊。

拿不到 WebGPU 时撤下两张空画布，保留 CSS 天气与玻璃。没有背景模糊支持或用户选择减少透明效果时使用实色卡面。

## 宿主布局归属

**不要修改 composer seat 的 position 或 isolation，也不要往里面挂世界天气。** 新会话 hero 阶段与首次发送后的 active 阶段保留同一 DOM，宿主通过 CSS 从普通布局切为 sticky；行内 relative 会阻止这次切换，覆盖整页的负层画布又会把消息合成与输入座绑在一起。只用零优先级 `:where()` 给 content 提供定位默认值，并监听阶段与会话属性同步几何。

统计区通过 `data-composer-dock` 与 `data-composer-stat` 统一外观，不移动宿主按钮或替换其 portal 弹窗。预留统计行高度；百分比外层也使用 inline-flex，避免 inline span 的基线多撑高 3px。保留 slot 的 display:contents。

季节按钮仍注册在 `sidebar.footer.action`，通过可撤销标记和 ResizeObserver 在账户右侧留位，窄侧栏上下排列。不要给账户祖先添加 `container-type` 或尺寸隔离，否则会改变 fixed 设置面板的包含块。

侧栏的 `data-siji-sidebar` 通过宿主按钮与拖拽行定位，路由/抽屉重挂时撤销旧标记。材质只用背景渐变、颜色和描边，不给侧栏祖先添加 transform、filter、backdrop-filter、isolation 或新裁切。选中项使用语义 aria 属性，不覆盖工作区缩进、拖拽伪元素与标题滚动。详见[侧栏设计](SIDEBAR-DESIGN.md)。

浮窗属于独立功能，不在主题内增加窗口、认证或会话逻辑；Safari 的系统置顶需要原生配套应用。详见[独立浮窗方案](FLOATING-WINDOW.md)。

## 构建契约

宿主只通过 `window.__ModuleLoader__.load({ id, factory })` 加载客户端，factory 的外部依赖只有宿主提供的 React。vgpu 打入客户端，WGSL 由 `@vgpu/wgsl/prepare` 在构建期预编译。

**不要逐行缩进打包后的 JS 文本**：它包含内联 WGSL，缩进会改变字符串字节并破坏 sourceChecksum。产物契约测试验证快照保持字节一致。`bun run verify:build` 同时检查着色器快照和两个插件产物。
