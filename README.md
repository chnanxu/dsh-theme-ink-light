<p align="center">
  <img src="assets/cover.png" alt="四时 Siji：春雨、夏夜、秋叶与冬霜" width="100%">
</p>

# 四时 · Siji

为 **DeepSeek Harness Web** 提供四季主题：春雨、夏夜、秋叶与冬霜，配合明暗配色和磨砂玻璃输入框。

[安装](#安装) · [四季预览](#四季预览) · [开发](docs/DEVELOPMENT.md) · [发布](docs/RELEASING.md)

## 安装

```sh
dsh plugin --profile web add https://github.com/chnanxu/dsh-theme-siji
```

安装后重新启动 `dsh web`。已经安装、只更新了插件产物时，强制刷新页面即可。

本地开发也可安装仓库根目录：

```sh
dsh plugin --profile web add /absolute/path/to/dsh-theme-siji
```

> 仓库与当前包名已统一为 `dsh-theme-siji`。旧版包名为 `dsh-theme-ink-light`，升级时先移除旧主题，避免两套主题同时覆盖配色。

## 使用

用户入口右侧的圆形季节按钮可以切换四季、明暗和跟随系统。收起侧栏时，主题按钮与用户入口上下排列。侧栏使用同源季节材质，保留 DSH 的宽度、工作区树与折叠交互。

默认按本地月份自动换季：3–5 月为春，6–8 月为夏，9–11 月为秋，12–2 月为冬。也可手动固定某一季，选择“随四时”后恢复自动切换。

- **春 · 砚池初雨**：分层细雨、玻璃水珠和轻涟漪。
- **夏 · 星夜流萤**：固定远星、缓慢游动且间歇发光的萤火虫。
- **秋 · 枯笔金风**：卷曲银杏、细叶脉和静止落叶。
- **冬 · 冻墨凝霜**：细雪、羽状窗霜和薄粉雪。

天气集中在页边，正文保持留白。输入框使用独立的季节材质，透出经过模糊的下层会话；底部统计区采用同色温的轻薄信息条。错误、警告等状态色跨季保持一致。

## 四季预览

<table>
  <tr>
    <td><img src="assets/spring.png" alt="春季浅色：细雨与凝露玻璃"><br>春 · 砚池初雨</td>
    <td><img src="assets/summer.png" alt="夏季深色：星夜与流萤"><br>夏 · 星夜流萤</td>
  </tr>
  <tr>
    <td><img src="assets/autumn.png" alt="秋季浅色：银杏与暖色玻璃"><br>秋 · 枯笔金风</td>
    <td><img src="assets/winter.png" alt="冬季深色：飘雪与边缘霜晶"><br>冬 · 冻墨凝霜</td>
  </tr>
</table>

预览使用当前着色器与主题样式渲染的示例界面，内容为演示数据。

## 兼容与偏好

- 面向 DSH 的 **Web 界面**，使用宿主的主题和插槽服务。
- 支持 WebGPU 的浏览器会显示动态天气；不可用时保留 CSS 气候底和输入框。
- 页面隐藏时暂停绘制；开启系统“减少动态效果”后使用静帧。
- 不支持背景模糊，或开启“减少透明效果”时，输入框恢复实色。
- 季节选择保存在本地，明暗偏好由宿主管理。插件不增加后端服务。

## 开发与发布

```sh
bun install --frozen-lockfile
bun run build
bun run check
```

源码位于 `src/`，预构建产物位于 `plugin/`。安装无需现场编译。详细说明：

- [开发、预览生成与回归测试](docs/DEVELOPMENT.md)
- [独立浮窗方案（尚未交付）](docs/FLOATING-WINDOW.md)
- [架构与宿主布局约束](docs/ARCHITECTURE.md)
- [打包与市场收录](docs/RELEASING.md)
- [更新记录](CHANGELOG.md)

## 许可

[MIT](LICENSE)
