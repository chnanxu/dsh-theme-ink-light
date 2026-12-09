/**
 * 浏览器布局回归：调用真实 installSeasonSurfaces，只替换 GPU 提交。
 * tools/serve-scroll-regression.ts 提供入口。结果放在 window.__scrollRegression。
 */
import { installSeasonSurfaces } from "../src/client/surface";
import { installControlsPlacement } from "../src/client/controls-placement";
import { styleText } from "../src/client/styles";
import { SEASON_ORDER, setSeasonMode } from "../src/client/season";
import { COMPOSER_SKINS, composerGlassFill } from "../src/client/tokens";

declare global {
  interface Window {
    __scrollRegression: { done: boolean; results: unknown[]; error?: string };
    __layoutGpu: { fail: boolean; boots: number };
  }
}

const style = document.createElement("style");
const nativeGpu = location.pathname === "/gpu";
style.textContent = `${styleText}
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  #shell { display: flex; flex-direction: column; width: 1100px; height: 720px; overflow: hidden; }
  header { flex: none; height: 76px; }
  [data-conversation-content] { position: relative; display: flex; flex: 1; flex-direction: column; min-height: 0; --dsh-chat-content-width: 680px; }
  [data-conversation-scroll] { display: flex; flex: 1; flex-direction: column; min-height: 0; margin-right: 2px; overflow-y: auto; scrollbar-gutter: stable; }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  article { flex: none; height: 2400px; }
  [data-composer-seat] { display: flex; flex: none; flex-direction: column; overflow-anchor: none; }
  #shell [data-composer-seat] { position: sticky; bottom: 0; margin-top: auto; z-index: 9; will-change: transform; }
  #phase-shell { display:flex; flex-direction:column; width:1100px; height:520px; overflow:hidden; }
  #phase-shell[data-phase="hero"] [data-conversation-scroll] { justify-content:center; }
  #phase-shell[data-phase="hero"] article { display:none; }
  #phase-shell[data-phase="active"] article { height:180px; }
  #phase-shell[data-phase="active"] [data-composer-seat] { position:sticky; bottom:0; margin-top:auto; z-index:9; will-change:transform; }
  [data-composer-card] { margin: 0 auto; width: calc(100% - 32px); max-width: 712px; height: 116px; border-radius: 18px; }
  #dock { flex: none; }
  textarea { width: 80%; }
`;
document.head.append(style);

function content() {
  const element = document.createElement("section");
  element.dataset.conversationContent = "";
  element.innerHTML = `<div data-conversation-scroll><article>Transcript</article><footer data-composer-seat><div data-composer-card><textarea>Test input selection</textarea></div><div id="dock" data-composer-dock><span data-composer-stat="activity"><button aria-haspopup="dialog" aria-expanded="false"><span>1 轮 73 步 · 194 tok/s</span></button></span><span data-composer-stat="usage"><button aria-haspopup="dialog" aria-expanded="false"><span>5.5M tok · 缓存命中 89%</span></button></span><span><button aria-haspopup="dialog" aria-expanded="false">9%</button></span></div></footer></div>`;
  return element;
}

const shell = document.createElement("main");
shell.id = "shell";
shell.innerHTML = "<header>DSH conversation layout regression</header>";
shell.append(content());
document.body.append(shell);
window.__scrollRegression = { done: false, results: [] };

async function frames(count = 6) {
  for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
}

function elements() {
  const get = (selector: string) => shell.querySelector<HTMLElement>(selector)!;
  return {
    content: get("[data-conversation-content]"),
    scroll: get("[data-conversation-scroll]"),
    seat: get("[data-composer-seat]"),
    card: get("[data-composer-card]"),
    transcript: get("article"),
  };
}

function measure() {
  const { scroll, seat } = elements();
  return {
    width: scroll.clientWidth,
    height: scroll.clientHeight,
    scrollWidth: scroll.scrollWidth,
    scrollHeight: scroll.scrollHeight,
    scrollTop: scroll.scrollTop,
    seatTop: seat.getBoundingClientRect().top,
    seatBottom: seat.getBoundingClientRect().bottom,
  };
}

function assert(value: boolean, message: string) {
  if (!value) throw new Error(message);
}

async function pinnedSamples() {
  const samples = [];
  for (let i = 0; i < 24; i++) {
    const { scroll } = elements();
    scroll.scrollTop = scroll.scrollHeight;
    await frames(1);
    samples.push(measure());
  }
  return samples;
}

async function main() {
  const foot = document.createElement("div");
  foot.style.cssText =
    "display:flex;flex-direction:column;width:264px;position:absolute;left:0;top:740px";
  foot.innerHTML = `<div style="display:flex;width:100%"><div data-slot="sidebar.footer.action" style="display:contents"><div data-siji-band><button class="siji-band__trigger" aria-label="四时">春</button></div></div></div><div style="width:100%"><div data-slot="sidebar.settings" style="display:contents"><button id="test-account" style="width:100%;height:40px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">用户 · 很长的用户名用来检查空间与省略</button><div id="test-fixed-settings" style="position:fixed;inset:0;pointer-events:none"></div></div></div>`;
  document.body.append(foot);
  const control = foot.querySelector<HTMLElement>("[data-siji-band]")!;
  const unplace = installControlsPlacement(control);
  try {
    for (const width of [264, 180, 36]) {
      foot.style.width = `${width}px`;
      await frames();
      const account = foot.querySelector<HTMLElement>("#test-account")!.getBoundingClientRect();
      const theme = control.getBoundingClientRect();
      const host = foot.getBoundingClientRect();
      const settings = foot
        .querySelector<HTMLElement>("#test-fixed-settings")!
        .getBoundingClientRect();
      assert(
        settings.left === 0 &&
          settings.top === 0 &&
          settings.width === document.documentElement.clientWidth &&
          settings.height === document.documentElement.clientHeight,
        "控件定位改变了设置面板的 fixed 包含块",
      );
      assert(theme.left >= host.left && theme.right <= host.right + 0.5, "主题按钮越出侧栏");
      if (width >= 144) {
        assert(theme.left >= account.right, "主题按钮没有位于用户按钮右侧");
        assert(
          Math.abs((theme.top + theme.bottom - account.top - account.bottom) / 2) < 1,
          "主题按钮没有与用户入口居中对齐",
        );
      } else {
        assert(theme.bottom <= account.top + 0.5, "收起侧栏时两个入口重叠");
      }
      window.__scrollRegression.results.push({
        case: `controls ${width}`,
        account: account.toJSON(),
        theme: theme.toJSON(),
      });
    }
  } finally {
    unplace();
    assert(!foot.hasAttribute("data-siji-controls-foot"), "控件卸载未清理宿主标记");
    foot.remove();
  }

  const phaseShell = document.createElement("main");
  phaseShell.id = "phase-shell";
  phaseShell.dataset.phase = "hero";
  phaseShell.append(content());
  document.body.append(phaseShell);
  const disposePhase = installSeasonSurfaces();
  try {
    await frames(12);
    const seat = phaseShell.querySelector<HTMLElement>("[data-composer-seat]")!;
    const input = phaseShell.querySelector("textarea")!;
    const worldCanvas = phaseShell.querySelector("[data-siji-world-canvas]");
    const materialCanvas = phaseShell.querySelector("[data-siji-composer-canvas]");
    input.focus();
    input.setSelectionRange(2, 7);
    phaseShell.dataset.phase = "active";
    phaseShell.querySelector<HTMLElement>("[data-conversation-content]")!.dataset.contentPhase =
      "active";
    phaseShell.querySelector("article")!.textContent = "First submitted message";
    await frames(12);
    assert(
      getComputedStyle(seat).position === "sticky",
      "首次发送后，主题行内定位覆盖宿主 sticky，输入框仍留在新会话布局",
    );
    const scroll = phaseShell.querySelector<HTMLElement>("[data-conversation-scroll]")!;
    const viewport = scroll.getBoundingClientRect();
    assert(
      Math.abs(seat.getBoundingClientRect().bottom - viewport.bottom) < 1,
      "首次发送后输入区没有停靠到底部",
    );
    assert(
      phaseShell.querySelector("[data-siji-world-canvas]") === worldCanvas,
      "首次发送重建了世界画布",
    );
    assert(
      phaseShell.querySelector("[data-siji-composer-canvas]") === materialCanvas,
      "首次发送重建了 composer 画布",
    );
    assert(
      document.activeElement === input && input.selectionStart === 2 && input.selectionEnd === 7,
      "首次发送布局切换破坏输入焦点或选区",
    );
    window.__scrollRegression.results.push({
      case: "first submission hero to active",
      position: getComputedStyle(seat).position,
      scrollHeight: scroll.scrollHeight,
      viewportHeight: scroll.clientHeight,
    });

    // hero.frame 可重建 scroll body，但保留 content、seat 与编辑器。
    // 只比较这三个节点会继续测量已经脱离 DOM 的旧滚动容器。
    const replacement = document.createElement("div");
    replacement.dataset.conversationScroll = "";
    replacement.append(...scroll.childNodes);
    scroll.replaceWith(replacement);
    phaseShell.style.height = "360px";
    await frames(12);
    const weather = phaseShell.querySelector<HTMLElement>("[data-siji-weather]")!;
    assert(
      Math.abs(weather.getBoundingClientRect().height - replacement.parentElement!.clientHeight) <
        1,
      "首次发送重建滚动容器后，天气仍使用旧视口几何",
    );
    assert(
      Math.abs(weather.getBoundingClientRect().top - replacement.getBoundingClientRect().top) < 1,
      "首次发送重建滚动容器后，天气没有对齐新视口",
    );
    window.__scrollRegression.results.push({ case: "first submission scroll replacement" });
  } finally {
    disposePhase();
    phaseShell.remove();
  }

  const bootsBeforeMain = nativeGpu ? 0 : window.__layoutGpu.boots;
  const baseline = measure();
  const themeListeners = new Set<() => void>();
  const dispose = installSeasonSurfaces((listener) => {
    themeListeners.add(listener);
    return () => themeListeners.delete(listener);
  });
  try {
    await frames();
    if (nativeGpu) {
      for (let i = 0; i < 600 && document.documentElement.dataset.sijiShader !== "on"; i++) {
        assert(
          document.documentElement.dataset.sijiShader !== "fallback",
          "浏览器 WebGPU 初始化或编译失败",
        );
        await frames(1);
      }
      assert(document.documentElement.dataset.sijiShader === "on", "浏览器 GPU 初始化超时");
      await frames();
    }
    const mounted = measure();
    assert(
      shell.querySelector("[data-siji-world-layer]")?.parentElement === elements().content,
      "世界画布没有独立于滚动容器与输入座",
    );
    assert(
      !elements().seat.style.position && !elements().seat.style.isolation,
      "天气层修改了输入座布局",
    );
    const samples = await pinnedSamples();
    const end = samples.at(-1)!;
    const report = {
      case: "long conversation",
      baseline,
      mounted,
      end,
      heights: samples.map((s) => s.scrollHeight),
    };
    window.__scrollRegression.results.push(report);
    console.log(JSON.stringify(report));
    assert(mounted.scrollWidth === baseline.scrollWidth, "天气层撑大横向滚动范围");
    const paint = elements().content.querySelector<HTMLElement>("[data-siji-world-layer]")!;
    const painted = elements()
      .content.querySelector<HTMLElement>("[data-siji-weather]")!
      .getBoundingClientRect();
    const edge = elements().content.getBoundingClientRect();
    assert(
      Math.abs(
        painted.right -
          (edge.left + elements().content.clientLeft + elements().content.clientWidth),
      ) < 1,
      "右侧滚动条预留区未被天气覆盖",
    );
    assert(
      ["strict", "content", "size layout style paint"].includes(getComputedStyle(paint).contain),
      "天气装饰层缺少绘制隔离",
    );
    assert(mounted.scrollHeight === baseline.scrollHeight, "天气层撑大纵向滚动范围");
    assert(
      samples.every((s) => s.scrollHeight === baseline.scrollHeight),
      "到底后 scrollHeight 持续变化",
    );
    assert(
      samples.every((s) => Math.abs(s.seatTop - end.seatTop) < 1),
      "到底后输入框抖动",
    );

    const dock = shell.querySelector<HTMLElement>("[data-composer-dock]")!;
    const dockContent = dock.innerHTML;
    dock.replaceChildren();
    await frames();
    assert(measure().scrollHeight === baseline.scrollHeight, "统计未返回时信息条没有预留高度");
    dock.innerHTML = dockContent;
    await frames();
    assert(measure().scrollHeight === baseline.scrollHeight, "统计到达时撑高会话");

    const materialCanvas = shell.querySelector("[data-siji-composer-canvas]");
    assert(materialCanvas instanceof HTMLCanvasElement, "缺少独立 composer 画布");
    assert(shell.querySelectorAll("canvas").length === 2, "世界和 composer 未各持一张画布");
    assert(materialCanvas!.parentElement === elements().card, "composer 画布未挂到输入卡");
    assert(getComputedStyle(materialCanvas!).pointerEvents === "none", "材质遮住输入命中");
    for (const season of SEASON_ORDER) {
      setSeasonMode(season);
      for (const scheme of ["light", "dark"] as const) {
        document.body.toggleAttribute("data-ds-dark-theme", scheme === "dark");
        for (const listener of themeListeners) listener();
        await frames();
        const skin = COMPOSER_SKINS[season][scheme];
        const sample = getComputedStyle(elements().card);
        const expected = document.createElement("div");
        const transparent =
          !window.matchMedia("(prefers-reduced-transparency: reduce)").matches &&
          CSS.supports("backdrop-filter", "blur(1px)");
        expected.style.backgroundColor = transparent
          ? composerGlassFill(season, scheme === "dark")
          : skin.fill;
        assert(
          sample.backgroundColor === expected.style.backgroundColor,
          `${season}/${scheme}：输入卡底板错误`,
        );
        assert(sample.boxShadow !== "none", `${season}/${scheme}：缺少独立轮廓`);
        assert(!transparent || sample.backdropFilter.includes("blur("), "输入卡没有模糊背后的会话");
        assert(
          getComputedStyle(elements().seat).backgroundColor === "rgba(0, 0, 0, 0)",
          "seat 实色底挡住玻璃背后的会话",
        );
        const state = measure();
        assert(state.scrollHeight === baseline.scrollHeight, "换季或明暗切换改变滚动尺寸");
      }
    }

    const textarea = shell.querySelector("textarea")!;
    textarea.focus();
    textarea.setSelectionRange(2, 7);
    for (const width of [390, 1024, 1400]) {
      shell.style.width = `${width}px`;
      elements().card.style.height = "232px";
      await frames();
      const sample = (await pinnedSamples()).at(-1)!;
      window.__scrollRegression.results.push({ case: `resize ${width}`, ...sample });
      assert(sample.scrollWidth === sample.width, `宽度 ${width}：横向溢出`);
      assert(sample.scrollHeight === baseline.scrollHeight + 116, `宽度 ${width}：尺寸反馈`);
      const dock = shell
        .querySelector<HTMLElement>("[data-composer-dock]")!
        .getBoundingClientRect();
      const card = elements().card.getBoundingClientRect();
      assert(
        dock.width <= card.width && dock.left >= card.left - 0.5 && dock.right <= card.right + 0.5,
        `宽度 ${width}：信息条越出输入卡`,
      );
      assert(dock.top >= card.bottom && dock.top - card.bottom < 12, "信息条与输入卡的间距不连续");
    }
    assert(document.activeElement === textarea, "调整尺寸使输入框丢失焦点");
    assert(textarea.selectionStart === 2 && textarea.selectionEnd === 7, "调整尺寸改变输入选区");

    const canvas = shell.querySelector("[data-siji-world-canvas]");
    assert(canvas instanceof HTMLCanvasElement, "没有挂载测试画布");
    elements().content.replaceWith(content());
    await frames(12);
    const remounted = measure();
    assert(shell.querySelector("[data-siji-world-canvas]") === canvas, "会话重挂没有复用世界画布");
    assert(
      shell.querySelector("[data-siji-composer-canvas]") === materialCanvas,
      "会话重挂没有复用 composer 画布",
    );
    if (!nativeGpu)
      assert(window.__layoutGpu.boots === bootsBeforeMain + 1, "会话重挂重新创建 GPU");
    assert(remounted.scrollWidth === remounted.width, "重挂后出现横向溢出");
    assert(remounted.scrollHeight === baseline.scrollHeight, "重挂后出现纵向溢出");

    elements().transcript.style.height = "60px";
    await frames();
    const short = measure();
    assert(short.scrollHeight === short.height, "短会话被天气层撑出滚动条");
    assert(getComputedStyle(elements().seat).position === "sticky", "改变了宿主 sticky 定位");
    window.__scrollRegression.results.push({ case: "short conversation", ...short });
  } finally {
    dispose();
  }
  assert(!shell.querySelector("canvas, [data-siji-weather]"), "卸载遗留气象或材质节点");

  if (!nativeGpu) {
    window.__layoutGpu.fail = true;
    elements().transcript.style.height = "2400px";
    const noGpuBaseline = measure();
    const disposeFallback = installSeasonSurfaces();
    try {
      await frames();
      const fallback = (await pinnedSamples()).at(-1)!;
      assert(fallback.scrollWidth === noGpuBaseline.scrollWidth, "CSS 降级横向溢出");
      assert(fallback.scrollHeight === noGpuBaseline.scrollHeight, "CSS 降级纵向溢出");
      assert(!shell.querySelector("canvas"), "降级后残留空画布");
      const cardStyle = getComputedStyle(elements().card);
      assert(
        cardStyle.backgroundColor !== "rgba(0, 0, 0, 0)" && cardStyle.boxShadow !== "none",
        "GPU 降级后输入卡消失",
      );
      setSeasonMode("summer");
      assert(
        elements().content.querySelector<HTMLElement>("[data-siji-weather]")?.dataset.season ===
          "summer",
        "降级后天气未随季节更新",
      );
      window.__scrollRegression.results.push({ case: "CSS fallback", ...fallback });
    } finally {
      disposeFallback();
    }
  }
  window.__scrollRegression.done = true;
  document.title = "PASS · weather scroll regression";
}

void main().catch((error: unknown) => {
  window.__scrollRegression.error = String(error);
  window.__scrollRegression.done = true;
  document.title = "FAIL · weather scroll regression";
  console.error(error);
});
