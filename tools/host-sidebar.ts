/** 宿主 SidebarRoot / Rows 的结构夹具；预览和回归共用，类名展开自导出的 CSS。 */
export function hostSidebar(platform = "web", label = "春", activePanel = false) {
  const toggle =
    '<button data-sidebar-toggle class="sidebar-iconButton sidebar-toggle" aria-label="收起侧栏">☰</button>';
  const panel = (name: string, glyph: string, active = false) =>
    `<div class="sidebar-panelEntry sidebar-panelEntryWide ${active ? "sidebar-panelEntryActive" : ""}"><button class="sidebar-panelRow" aria-label="${name}" ${active ? 'aria-current="page"' : ""}><span class="sidebar-panelGlyph" aria-hidden="true">${glyph}</span><span class="sidebar-panelTitle sidebar-wide">${name}</span></button></div>`;
  return `<div class="sidebar-root" style="width:280px">
    ${platform === "darwin" ? `<div class="sidebar-topStrip" data-window-drag>${toggle}</div>` : ""}
    <div class="sidebar-logoRow" data-window-drag><span class="sidebar-brand sidebar-wide"><span class="sidebar-brandIdentity"><span class="sidebar-brandName">DeepSeek Harness</span></span></span>${platform === "darwin" ? "" : toggle}</div>
    <div class="sidebar-newSessionRow"><span data-slot="sidebar.session.action" style="display:contents"><button id="new" class="sidebar-newSession" aria-label="新会话"><span class="sidebar-newSessionContent">＋ <span class="sidebar-wide">新会话</span></span></button></span></div>
    <div class="sidebar-scrollRegion"><div class="sidebar-scrollArea" data-sidebar-scrollport>
      <nav class="sidebar-panelList" aria-label="全局导航">${panel("插件", "◇", activePanel)}${panel("插件市场", "▦")}${panel("运行历史", "◷")}</nav>
      <div class="sidebar-regionArea"><span data-slot="sidebar.workspaces" style="display:contents"><div role="tree" aria-label="工作区">
        <div role="treeitem" aria-expanded="true" data-row-key="workspace:preview" class="workspace-projectRow" style="height:36px"><span aria-hidden="true">▾</span><span class="workspace-projectText">我的项目</span></div>
        <div role="group" style="--dsh-workspace-indent:12px">
          <div role="treeitem" aria-selected="true" tabindex="0" class="workspace-sessionRow workspace-selected" style="height:36px"><span class="workspace-title">四时主题预览</span></div>
          <div role="treeitem" aria-selected="false" tabindex="0" class="workspace-sessionRow" style="height:36px"><span class="workspace-title">构建与验证 · 中文 English 日本語的长会话标题</span></div>
        </div>
      </div></span></div>
    </div><span class="sidebar-scrollFade" aria-hidden="true"></span></div>
    <div class="sidebar-footArea"><div class="sidebar-footerActions"><span data-slot="sidebar.footer.action" style="display:contents"><div data-siji-band><button class="siji-band__trigger" aria-label="四时主题"><span class="siji-band__pip">${label}</span></button></div></span></div><div class="sidebar-settingsArea"><span data-slot="sidebar.settings" style="display:contents"><button class="fixture-account" aria-label="用户设置"><span class="fixture-avatar">用</span><span class="sidebar-wide">本地用户</span></button><div id="settings-probe" style="position:fixed;inset:0;pointer-events:none;visibility:hidden"></div></span></div></div>
  </div>`;
}

/** 账户占位内容；账户行为由宿主管理，测试只模拟其按钮和 fixed 面板尺寸。 */
export const accountFixtureCss = `
.fixture-account{display:flex;align-items:center;gap:10px;box-sizing:border-box;width:100%;height:44px;padding:6px 8px;border:0;border-radius:12px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}
.fixture-avatar{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;background:var(--dsw-alias-bg-layer-3);font-size:12px}
.sidebar-collapsed .fixture-account{width:36px;height:36px;padding:4px}
`;

export function scopeHostCss(source: string, name: string) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\.([a-zA-Z_][\w-]*)/g, (_, local) => "." + name + "-" + local)
    .replace(/:global\(([^)]+)\)/g, "$1");
}
