/** 真实宿主 CSS + ThemePresenter + 已构建插件；不连接账户或发送模型请求。 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { COMPOSER_SKINS, SEASON_SKINS, composerGlassFill } from "../src/client/tokens";
import { withChrome } from "./chrome.mjs";
import { hostSidebar, accountFixtureCss, scopeHostCss } from "./host-sidebar";

const host = resolve(process.env.SIJI_HOST_CSS_DIR ?? ".cache/theme-css");
const out = resolve(".cache/verification/host");
await mkdir(out, { recursive: true });
const build = await Bun.build({
  entrypoints: [resolve(host, "theme-presenter.ts")],
  target: "browser",
  format: "cjs",
});
assert(build.success, "先运行 scripts/extract-theme-css.sh 导出宿主 CSS 与 ThemePresenter");
const placement = await Bun.build({
  entrypoints: [resolve("src/client/controls-placement.ts")],
  target: "browser",
  format: "cjs",
});
assert(placement.success, "账户控件布局模块构建失败");
const css = await Promise.all(
  [
    "design-platform",
    "gradient-shadow-text",
    "layout",
    "sidebar",
    "workspace",
    "conversation",
    "input",
    "chat",
  ].map(async (name) => {
    const source = await readFile(resolve(host, name + ".css"), "utf8");
    if (name === "design-platform" || name === "gradient-shadow-text") return source;
    // 只展开 CSS Module 的类名作用域，保留宿主的属性、阶段选择器和优先级。
    return scopeHostCss(source, name);
  }),
);
const file = resolve(out, "fixture.html");
await writeFile(
  file,
  `<!doctype html><html><meta charset="utf-8"><style>${css.join("\n")}
  html,body{margin:0;font:14px -apple-system,sans-serif;color:var(--dsw-alias-label-primary)}
  #fixture{width:1100px;height:720px}
  .layout-frame{grid-template-columns:280px minmax(0,1fr)}
  ${accountFixtureCss}
  [data-composer-card]{border-radius:18px}
  ::-webkit-scrollbar{width:8px;height:8px}
  </style><body><div id="fixture"></div></body></html>`,
);

const config = {
  sidebars: Object.fromEntries(
    ["web", "darwin"].map((platform) => [platform, hostSidebar(platform, "春", true)]),
  ),
  placement: await placement.outputs[0]!.text(),
  client: await readFile(resolve(process.env.SIJI_TEST_CLIENT ?? "plugin/client.js"), "utf8"),
  presenter: await build.outputs[0]!.text(),
  palettes: SEASON_SKINS,
  composer: Object.fromEntries(
    Object.keys(SEASON_SKINS).map((season) => [
      season,
      Object.fromEntries(
        ["light", "dark"].map((scheme) => [
          scheme,
          composerGlassFill(season as keyof typeof COMPOSER_SKINS, scheme === "dark"),
        ]),
      ),
    ]),
  ),
};

const harness = String.raw`async (config) => {
  const {ThemePresenter} = new Function('const module={exports:{}};' + config.presenter + ';return module.exports;')();
  const {installControlsPlacement} = new Function('const module={exports:{}};' + config.placement + ';return module.exports;')();
  Object.defineProperty(navigator, 'gpu', {value: null, configurable: true});
  const frames = async (count=6) => {for(let i=0;i<count;i++) await new Promise(requestAnimationFrame)};
  const check = (ok, message) => {if(!ok) throw new Error(message)};
  const color = (value) => {
    const probe=document.createElement('i');probe.style.color=value;document.body.append(probe);
    const result=getComputedStyle(probe).color;probe.remove();return result;
  };
  const fixture = document.querySelector('#fixture');
  const results = [];
  for (const platform of ['web','darwin']) {
    document.documentElement.toggleAttribute('data-platform',platform === 'darwin');
    if(platform === 'darwin') document.documentElement.dataset.platform='darwin';
    for(const season of Object.keys(config.palettes)) {
      fixture.style.height='720px';
      fixture.innerHTML='<main class="layout-frame"><aside id="sidebar" class="layout-sidebarCol">' + config.sidebars[platform] + '<div hidden><a id="link" style="color:var(--dsw-alias-link)">链接</a><div id="selector" style="background:var(--dsw-specific-selector)">选择器</div><div id="code" style="background:var(--dsw-alias-markdown-code-block-banner)">代码</div></div></aside><section id="conversation" class="layout-centerCol conversation-root" data-phase="hero"><header class="conversation-header conversation-headerBlank"><div style="height:30px">新会话</div></header><div class="conversation-body" data-conversation-content data-content-phase="hero" style="--dsh-conversation-column-width:860px;--dsh-conversation-viewport-width:852px"><div class="conversation-scrollBody" data-conversation-scroll><footer class="conversation-composerSeat" data-composer-seat><div class="conversation-composerStack conversation-composerHero"><div class="input-root input-hero"><div class="input-card" data-composer-card><div contenteditable style="height:52px;padding:16px">输入内容</div><div style="padding:8px;display:flex;justify-content:flex-end"><button id="send" class="input-primary">↑</button></div></div><div data-composer-dock><span data-composer-stat="activity"><button>1 轮 1 步</button></span></div></div></div></footer></div></div></section></main>';
      localStorage.setItem('siji.season',season);
      let plugin;
      window.__ModuleLoader__={load:({factory}) => {plugin=factory(()=>({}))}};
      new Function(config.client)();
      const presenter=new ThemePresenter();
      const listeners=new Set();
      const disposers=[];
      let scheme='light', table={};
      const publish=() => {
        presenter.apply({preference:scheme,active:{colorScheme:scheme,tokens:Object.fromEntries(Object.entries(table).map(([name,value])=>[name,value[scheme]]))},fontSizes:{text:14,code:11,terminal:13},fontFamilies:{text:'',code:'',terminal:''}});
        for(const listener of listeners) listener();
      };
      const theme={
        getTheme:()=>({preference:scheme}),
        setTheme:next=>{scheme=next;publish()},
        overrideTokens:(_source,next)=>{table=next;publish();return()=>{table={};publish()}},
      };
      publish();
      const defaultSend=getComputedStyle(document.querySelector('#send')).backgroundColor;
      const ctx={theme,effect:callback=>{const dispose=callback();if(dispose) disposers.push(dispose);return dispose??(()=>{})},on:(_event,listener)=>{listeners.add(listener);return()=>listeners.delete(listener)},slots:{inject:(_name,callback)=>callback(),register:()=>()=>{}}};
      plugin.apply(ctx);
      disposers.push(installControlsPlacement(document.querySelector('[data-siji-band]')));
      for(const next of ['light','dark']) {
        theme.setTheme(next);
        await frames(12);
        const skin=config.palettes[season][next];
        const id=platform+'/'+season+'/'+next;
        const sample=(selector,property,value)=>check(getComputedStyle(document.querySelector(selector))[property]===color(value),id+' '+selector+' '+property+'：'+getComputedStyle(document.querySelector(selector))[property]+' ≠ '+color(value));
        sample('body','backgroundColor',skin.base);
        sample('#send','backgroundColor',skin.brand);
        sample('#send','color',next==='dark'?skin.base:skin.layer1);
        sample('#link','color',skin.brand);
        sample('#selector','backgroundColor',skin.layer2);
        sample('#code','backgroundColor',next==='dark'?skin.layer1:skin.layer2);
        sample('[data-composer-card]','backgroundColor',config.composer[season][next]);
        const side=document.querySelector('[data-siji-sidebar]');
        check(side && side.clientWidth===280,id+' 没有识别真实侧栏根节点');
        sample('[role="treeitem"][aria-selected="true"]','backgroundColor',skin.active);
        sample('.sidebar-panelEntryActive','backgroundColor',skin.active);
        check(getComputedStyle(side).backgroundImage.includes('radial-gradient'),id+' 侧栏材质未应用');
        const band=document.querySelector('[data-siji-band]');
        const account=document.querySelector('.fixture-account');
        check(band.getBoundingClientRect().left>=account.getBoundingClientRect().right-1,id+' 四时按钮未放在账户右侧');
        const fixed=document.querySelector('#settings-probe').getBoundingClientRect();
        check(fixed.width===innerWidth&&fixed.height===innerHeight,id+' 侧栏材质改变了 fixed 设置面板的包含块');
        const selected=document.querySelector('[role="treeitem"][aria-selected="true"]');
        selected.focus();
        check(getComputedStyle(selected).outlineWidth==='2px',id+' 键盘焦点轮廓缺失 '+JSON.stringify({active:document.activeElement?.outerHTML,visible:selected.matches(':focus-visible'),outline:getComputedStyle(selected).outline,rect:selected.getBoundingClientRect().toJSON()}));
        check(getComputedStyle(selected).boxShadow!=='none',id+' 当前会话缺少描边层次');
        for(const width of [180,280]) {
          side.style.width=width+'px';fixture.firstElementChild.style.gridTemplateColumns=width+'px minmax(0,1fr)';
          await frames(2);
          const port=side.querySelector('[data-sidebar-scrollport]');
          check(port.scrollWidth<=port.clientWidth+1,id+' 长标题导致侧栏横向溢出');
        }
        results.push({case:id+'/sidebar expanded and narrow',passed:true});
        if(platform==='web') {
          sample('#sidebar','backgroundColor',next==='dark'?skin.base:skin.layer2);
          sample('#new','backgroundColor',skin.layer1);
        } else {
          const sidebar=getComputedStyle(document.querySelector('#sidebar'));
          check(sidebar.backgroundImage.includes(color(skin.brand).replace('rgb(', 'rgba(').replace(')', ', 0.03)')),id+' 原生侧栏仍有默认蓝紫染色');
        }
        check(getComputedStyle(document.querySelector('.siji-vignette')).opacity==='0.5',id+' 暗角再次压暗页面');
        results.push({case:id,base:color(skin.base),accent:getComputedStyle(document.querySelector('#send')).backgroundColor});
      }
      const side=document.querySelector('[data-siji-sidebar]');
      const checkRail=async()=>{
        side.classList.add('sidebar-collapsed');side.style.width='56px';
        fixture.firstElementChild.style.gridTemplateColumns='56px minmax(0,1fr)';
        side.querySelectorAll('.sidebar-wide').forEach(el=>el.style.display='none');
        side.querySelectorAll('.sidebar-panelEntryWide').forEach(el=>el.classList.remove('sidebar-panelEntryWide'));
        side.querySelector('[data-slot="sidebar.workspaces"]').style.display='none';
        side.querySelector('[data-sidebar-scrollport]').removeAttribute('data-sidebar-scrollport');
        await frames();
        const band=side.querySelector('[data-siji-band]').getBoundingClientRect();
        const account=side.querySelector('.fixture-account').getBoundingClientRect();
        check(band.bottom<=account.top+1,platform+'/'+season+' 收起侧栏没有恢复上下排列');
        check(side.scrollWidth<=56,platform+'/'+season+' 收起侧栏溢出');
        side.classList.remove('sidebar-collapsed');side.style.width='280px';
        fixture.firstElementChild.style.gridTemplateColumns='280px minmax(0,1fr)';
        side.querySelectorAll('.sidebar-wide').forEach(el=>el.style.removeProperty('display'));
        side.querySelectorAll('.sidebar-panelEntry').forEach(el=>el.classList.add('sidebar-panelEntryWide'));
        side.querySelector('[data-slot="sidebar.workspaces"]').style.display='contents';
        side.querySelector('.sidebar-scrollArea').setAttribute('data-sidebar-scrollport','');
        side.setAttribute('role','dialog');side.dataset.shortcutModal='sidebar';
        await frames();
        check(side.getBoundingClientRect().width===280,'抽屉尺寸受主题干扰');
        side.removeAttribute('role');side.removeAttribute('data-shortcut-modal');
        results.push({case:platform+'/'+season+'/sidebar rail and drawer',passed:true});
      };
      await checkRail();
      // 宿主在路由/抽屉变化时重挂整个侧栏，主题必须清理旧标记并识别新节点。
      const template=document.createElement('template');template.innerHTML=config.sidebars[platform];
      const replacementSide=template.content.firstElementChild;side.replaceWith(replacementSide);await frames();
      disposers.push(installControlsPlacement(replacementSide.querySelector('[data-siji-band]')));
      check(!side.hasAttribute('data-siji-sidebar')&&replacementSide.hasAttribute('data-siji-sidebar'),'侧栏重挂没有迁移可撤销标记');
      const root=document.querySelector('#conversation');
      const content=document.querySelector('[data-conversation-content]');
      const seat=document.querySelector('[data-composer-seat]');
      let scroll=document.querySelector('[data-conversation-scroll]');
      const card=document.querySelector('[data-composer-card]');
      const editor=card.querySelector('[contenteditable]');
      editor.focus();
      const selection=getSelection(),range=document.createRange();range.selectNodeContents(editor);selection.removeAllRanges();selection.addRange(range);
      root.dataset.phase=content.dataset.contentPhase='active';
      content.dataset.conversationSession='first-submission';
      root.querySelector('header').classList.remove('conversation-headerBlank');
      seat.querySelector('.conversation-composerStack').classList.remove('conversation-composerHero');
      seat.querySelector('.input-root').classList.remove('input-hero');
      const view=document.createElement('div');view.dataset.slot='conversation.session';view.style.display='contents';
      view.innerHTML='<div class="conversation-viewArea"><div class="chat-frame"><div class="chat-root"><div class="chat-scroll"><article id="message" style="height:180px">首次发送的消息</article></div></div></div></div>';
      scroll.prepend(view);
      await frames(12);
      const pinned=()=>{
        check(getComputedStyle(seat).position==='sticky',platform+'/'+season+' 首次发送后输入座不是 sticky');
        check(Math.abs(seat.getBoundingClientRect().bottom-scroll.getBoundingClientRect().bottom+scroll.clientTop)<2,platform+'/'+season+' 输入座未停靠底部');
        check(!seat.style.position&&!seat.style.isolation,'主题修改了输入座样式');
      };
      pinned();
      check(document.activeElement===editor&&getSelection().toString()==='输入内容','首次发送破坏编辑器焦点或选区');
      const message=document.querySelector('#message'),rect=message.getBoundingClientRect();
      check(rect.height>=180&&rect.top>=scroll.getBoundingClientRect().top-1,'消息区域没有进入可见视口');
      check(message.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+12)),'天气或输入层遮住消息');
      const replacement=document.createElement('div');replacement.className=scroll.className;replacement.dataset.conversationScroll='';
      replacement.append(...scroll.childNodes);scroll.replaceWith(replacement);scroll=replacement;
      fixture.style.height='560px';await frames(12);pinned();
      const weather=content.querySelector('[data-siji-weather]');
      check(weather.parentElement.parentElement===content,'天气仍挂在 sticky 输入座');
      check(Math.abs(weather.getBoundingClientRect().height-content.clientHeight)<1,'天气未匹配当前会话表面');
      check(Math.abs(weather.getBoundingClientRect().right-(content.getBoundingClientRect().left+content.clientLeft+content.clientWidth))<1,'右侧滚动条预留区未覆盖');
      message.style.height='2400px';await frames();
      const height=scroll.scrollHeight;
      for(let i=0;i<12;i++){scroll.scrollTop=scroll.scrollHeight;await frames(1);check(scroll.scrollHeight===height,'触底滚动范围持续增长');pinned()}
      results.push({case:platform+'/'+season+'/first submission and scroll replacement',passed:true});
      for(const dispose of disposers.reverse()) dispose();
      theme.setTheme('light');
      await frames(12);
      check(getComputedStyle(document.querySelector('#send')).backgroundColor===defaultSend,'卸载没有恢复宿主配色');
      check(!document.querySelector('[data-siji-weather],#siji-optics,#siji-style'),'卸载遗留主题层');
      check(!document.querySelector('[data-siji-sidebar],[data-siji-controls-foot],[data-siji-controls-account]'),'卸载遗留侧栏标记');
      presenter.dispose();
    }
  }
  return results;
}`;

const run = async (page: { evaluate(expression: string): Promise<unknown> }) => {
  const results = await page.evaluate(`(${harness})(${JSON.stringify(config)})`);
  await writeFile(
    resolve(out, process.env.SIJI_TEST_WEBKIT === "1" ? "webkit.json" : "chrome.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      engine: process.env.SIJI_TEST_WEBKIT === "1" ? "WebKit" : "Chrome",
      cases: (results as unknown[]).length,
      passed: true,
    }),
  );
};

if (process.env.SIJI_TEST_WEBKIT === "1") {
  const { webkit } = await import(
    pathToFileURL(
      resolve(
        process.env.SIJI_TEST_PLAYWRIGHT ??
          ".cache/browser-tools/node_modules/playwright/index.mjs",
      ),
    ).href
  );
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.goto(pathToFileURL(file).href);
    await page.keyboard.press("Tab");
    await run({ evaluate: (expression) => page.evaluate(expression) });
  } finally {
    await browser.close();
  }
} else {
  await withChrome(1440, 1000, async (page) => {
    await page.send("Page.navigate", { url: pathToFileURL(file).href });
    for (let i = 0; i < 100; i++) {
      if (await page.evaluate("!!document.querySelector('#fixture')")) break;
      await new Promise((tick) => setTimeout(tick, 50));
    }
    await page.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await page.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await run(page);
  });
}
