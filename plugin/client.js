// dsh-theme-ink-light — 浏览器半部（B+A：玻璃与光 × 纸与墨）
//
// 由 dsh-client-modules 在 /plugins/dsh-theme-ink-light/client.js 加载，经
// window.__ModuleLoader__ 的懒 CJS 模块表执行；factory 里的 require 只解析
// 平台种子模块与已注册的客户端包。这里只 require('react')。
//
// 三层，越往下风险越大，失败只影响自己那一层：
//   1. ctx.theme.overrideTokens 铺一层明暗成对的别名令牌（改配色，不改结构）。
//   2. 自持 <style>：只写 [data-ink-*] 子树与一层 [data-ink-optics] 光学叠层，
//      零宿主选择器；随 entry 卸载整张摘除。
//   3. conversation.composer.dock 里的「墨光状态带」，用自有 DOM 承载签名动效 ——
//      宿主类名是哈希的，强反馈只能落在自己的元素上。
//
// 不覆盖宿主类名、不 import 其他功能包的运行时值、不做常驻 will-change。
// 光学层默认走 T0（纯 CSS/SVG，零 GPU）；T1 WebGL2 / T2 vgpu(WebGPU) 只探能力、不启用。

window.__ModuleLoader__.load({
	id: "dsh-theme-ink-light",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const React = require("react");
		const h = React.createElement;

		/* ------------------------------------------------------------------ *
		 * 令牌层：17 对明暗别名
		 * ------------------------------------------------------------------ */

		/** 明暗成对；overrideTokens 只接受成对值，裸字符串会抛 TypeError。 */
		const pair = (light, dark) => ({ light, dark });

		const SOURCE = "ink-light";

		const TOKENS = {
			/* 画布与层级：暖中性哑光底 */
			"--dsw-alias-bg-base": pair("#F5F3EF", "#0C0B0D"),
			"--dsw-alias-bg-layer-1": pair("#FBFAF7", "#131215"),
			"--dsw-alias-bg-layer-2": pair("#F0EDE7", "#191A1E"),
			"--dsw-alias-bg-layer-3": pair("#E7E3DA", "#202127"),
			"--dsw-alias-bg-overlay": pair("rgba(20,18,16,0.36)", "rgba(8,7,10,0.62)"),
			/* 描边：层级主要由 1px 发丝线承担 */
			"--dsw-alias-border-l1": pair("#E4DFD5", "#26262C"),
			"--dsw-alias-border-l2": pair("#D5CEC0", "#32333A"),
			"--dsw-alias-border-l3": pair("#C4BBA9", "#42444C"),
			"--dsw-alias-border-l4": pair("#A9A08D", "#565965"),
			/* 文字三档：17 / 14 / 12 靠颜色分层，不靠字号膨胀 */
			"--dsw-alias-label-primary": pair("#1A1815", "#F2F0EC"),
			"--dsw-alias-label-secondary": pair("#5F5A52", "#A7A5A0"),
			"--dsw-alias-label-tertiary": pair("#8A8378", "#75747A"),
			/* 唯一冷光签名 */
			"--dsw-alias-brand-primary": pair("#4C55C8", "#94A4FF"),
			/* 状态 */
			"--dsw-alias-state-success-primary": pair("#3E6B3A", "#7FB183"),
			"--dsw-alias-state-warn-primary": pair("#8A5F14", "#E0AE52"),
			"--dsw-alias-state-error-primary": pair("#A6362E", "#E8736A"),
			"--dsw-alias-state-idle-primary": pair("#8A8378", "#75747A"),
			/* 结构面：让侧栏/菜单/输入槽跟画布同一族，不然暖底配冷灰会脏 */
			"--dsw-specific-sidebar-fill": pair("#EFEBE4", "#111013"),
			"--dsw-specific-sidebar-nav-item-active": pair("#E7E3DA", "#1D1E23"),
			"--dsw-specific-sidebar-nav-item-active-accent": pair("#4C55C8", "#94A4FF"),
			"--dsw-specific-menu": pair("#FBFAF7", "#1A1B20"),
			"--dsw-specific-input-major": pair("#FBFAF7", "#16171B"),
			"--dsw-specific-bubble": pair("#EDE9E1", "#1E1F25"),
		};

		/* ------------------------------------------------------------------ *
		 * 样式
		 * ------------------------------------------------------------------ */

		const STYLE_ID = "ink-light-style";
		const OPTICS_ID = "ink-light-optics";

		/* 动效谱：T1 反馈 90 / T2 过渡 140 / T3 空间 220 / T4 面板 320 / 落定回弹 180 */
		const CSS = `
:root {
  --ink-t1: 90ms;
  --ink-t2: 140ms;
  --ink-t3: 220ms;
  --ink-t4: 320ms;
  --ink-ease: cubic-bezier(0.2, 0, 0, 1);
  --ink-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --ink-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* ---------------- 光学层 T0：颗粒 + 暗角，零 GPU ---------------- */

[data-ink-optics] {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  contain: strict;
}
[data-ink-optics] .ink-grain {
  position: absolute;
  inset: 0;
  opacity: 0.028;
  background-repeat: repeat;
  background-size: 168px 168px;
  background-image: var(--ink-grain-url);
}
[data-ink-optics] .ink-vignette {
  position: absolute;
  inset: 0;
  opacity: 0.5;
  background:
    radial-gradient(120% 90% at 50% 0%, transparent 55%, rgba(0, 0, 0, 0.045) 100%),
    radial-gradient(90% 60% at 50% 100%, rgba(0, 0, 0, 0.05), transparent 60%);
}
body[data-ds-dark-theme] [data-ink-optics] .ink-grain { opacity: 0.05; }
body[data-ds-dark-theme] [data-ink-optics] .ink-vignette {
  background:
    radial-gradient(120% 90% at 50% 0%, transparent 50%, rgba(0, 0, 0, 0.4) 100%),
    radial-gradient(90% 60% at 50% 100%, rgba(140, 160, 255, 0.05), transparent 60%);
  opacity: 0.85;
}
@media (prefers-reduced-transparency: reduce) {
  [data-ink-optics] .ink-vignette { background: none; }
}

/* ---------------- 墨光状态带 ---------------- */

[data-ink-band] {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(760px, 100%);
  margin: 10px auto 0;
  padding: 6px 8px 6px 13px;
  border: 1px solid var(--dsw-alias-border-l1, #E4DFD5);
  border-radius: 999px;
  background: color-mix(in oklab, var(--dsw-alias-bg-layer-1, #FBFAF7) 88%, transparent);
  backdrop-filter: blur(18px) saturate(150%);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.7),
    0 10px 26px rgba(20, 18, 16, 0.07);
  color: var(--dsw-alias-label-secondary, #5F5A52);
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12px;
  line-height: 1.4;
  letter-spacing: 0.02em;
  user-select: none;
  transition:
    border-color var(--ink-t2) var(--ink-ease),
    box-shadow var(--ink-t3) var(--ink-ease-out),
    color var(--ink-t2) var(--ink-ease);
}
body[data-ds-dark-theme] [data-ink-band] {
  background: color-mix(in oklab, var(--dsw-alias-bg-layer-2, #191A1E) 72%, transparent);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.13),
    0 16px 40px rgba(0, 0, 0, 0.45);
}
@media (prefers-reduced-transparency: reduce) {
  [data-ink-band] {
    background: var(--dsw-alias-bg-layer-1, #FBFAF7);
    backdrop-filter: none;
  }
  body[data-ds-dark-theme] [data-ink-band] {
    background: var(--dsw-alias-bg-layer-2, #191A1E);
  }
}

[data-ink-band][data-phase="running"] {
  border-color: color-mix(in oklab, var(--dsw-alias-brand-primary, #4C55C8) 55%, transparent);
  color: var(--dsw-alias-label-primary, #1A1815);
}
[data-ink-band][data-phase="error"] {
  border-color: color-mix(in oklab, var(--dsw-alias-state-error-primary, #A6362E) 62%, transparent);
  color: var(--dsw-alias-state-error-primary, #A6362E);
}

[data-ink-band] .ink-cells {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 12px;
}
[data-ink-band] .ink-cell {
  width: 3px;
  height: 12px;
  border-radius: 1px;
  background: var(--dsw-alias-border-l3, #C4BBA9);
  opacity: 0.4;
  transition:
    background-color var(--ink-t1) var(--ink-ease),
    opacity var(--ink-t1) var(--ink-ease),
    box-shadow var(--ink-t2) var(--ink-ease);
}
[data-ink-band][data-phase="running"] .ink-cell {
  background: var(--dsw-alias-brand-primary, #4C55C8);
  opacity: 1;
  box-shadow: 0 0 8px color-mix(in oklab, var(--dsw-alias-brand-primary, #4C55C8) 55%, transparent);
}
[data-ink-band][data-phase="error"] .ink-cell {
  background: var(--dsw-alias-state-error-primary, #A6362E);
  opacity: 0.75;
}

[data-ink-band] .ink-label {
  font-variant-numeric: tabular-nums;
  min-width: 3.6em;
  transition: color var(--ink-t2) var(--ink-ease);
}
[data-ink-band] .ink-time {
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary, #8A8378);
  opacity: 0.9;
}
[data-ink-band] .ink-grow { flex: 1 1 auto; }

/* 临时诊断芯片：把 WebGPU 能力写进界面，省掉开 DevTools 的一步。 */
[data-ink-band] .ink-chip {
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-tertiary, #8A8378);
  border: 1px solid var(--dsw-alias-border-l1, #E4DFD5);
  border-radius: 999px;
  padding: 1px 7px;
  opacity: 0.7;
  white-space: nowrap;
}
[data-ink-band] .ink-chip[data-state="yes"] {
  color: var(--dsw-alias-state-success-primary, #3E6B3A);
  border-color: currentColor;
  opacity: 1;
}
[data-ink-band] .ink-chip[data-state="no"] {
  color: var(--dsw-alias-state-error-primary, #A6362E);
  border-color: currentColor;
  opacity: 1;
}

[data-ink-band] .ink-btn {
  position: relative;
  overflow: hidden;
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2, #D5CEC0);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  padding: 3px 12px;
  cursor: pointer;
  will-change: auto;
  transition:
    transform var(--ink-t1) var(--ink-ease),
    border-color var(--ink-t2) var(--ink-ease),
    background-color var(--ink-t2) var(--ink-ease),
    box-shadow var(--ink-t2) var(--ink-ease);
}
[data-ink-band] .ink-btn:hover {
  border-color: var(--dsw-alias-border-l3, #C4BBA9);
  background: color-mix(in oklab, var(--dsw-alias-bg-layer-2, #F0EDE7) 70%, transparent);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--dsw-alias-brand-primary, #4C55C8) 10%, transparent);
}
[data-ink-band] .ink-btn:active {
  transform: scale(0.965);
}
[data-ink-band] .ink-btn:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #4C55C8);
  outline-offset: 2px;
}

/* 签名：一道冷光扫过。真实元素承载，不用 ::after（WAAPI 伪元素支持不一）。 */
[data-ink-band] .ink-sweep {
  position: absolute;
  inset: -1px;
  background: linear-gradient(
    100deg,
    transparent 0%,
    color-mix(in oklab, var(--dsw-alias-brand-primary, #4C55C8) 62%, transparent) 50%,
    transparent 100%
  );
  opacity: 0;
  transform: translateX(-100%);
  pointer-events: none;
}

@media (prefers-reduced-motion: reduce) {
  [data-ink-band],
  [data-ink-band] .ink-cell,
  [data-ink-band] .ink-btn,
  [data-ink-band] .ink-label {
    transition: opacity var(--ink-t1) linear;
  }
  [data-ink-band] .ink-btn:active { transform: none; }
}
`;

		/** 168px 的 feTurbulence 噪声块，编码成 data URI 做重复贴图（零请求）。 */
		function grainUrl() {
			const svg =
				'<svg xmlns="http://www.w3.org/2000/svg" width="168" height="168">' +
				'<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/>' +
				'<feColorMatrix type="saturate" values="0"/></filter>' +
				'<rect width="168" height="168" filter="url(#n)" opacity="0.6"/></svg>';
			return 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
		}

		/** 装一张自持样式表；返回摘除函数。 */
		function installStyle() {
			let el = document.getElementById(STYLE_ID);
			if (el === null || String(el.tagName).toUpperCase() !== "STYLE") {
				el = document.createElement("style");
				el.id = STYLE_ID;
				(el.head || document.head || document.body).appendChild(el);
			}
			el.textContent = CSS;
			return () => {
				if (el.parentNode !== null) el.parentNode.removeChild(el);
			};
		}

		/* ------------------------------------------------------------------ *
		 * 光学层：T0 常驻；T1/T2 只探能力，探到也先不启用
		 * ------------------------------------------------------------------ */

		/** 一次性能力探测：只写 data-ink-optics，探完立刻丢弃 context。 */
		function probeOptics() {
			const out = { tier: "css", webgpu: false, webgl2: false };
			try {
				out.webgpu = typeof navigator !== "undefined" && navigator.gpu !== undefined && navigator.gpu !== null;
			} catch {
				out.webgpu = false;
			}
			try {
				const canvas = document.createElement("canvas");
				const gl = canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false });
				out.webgl2 = gl !== null;
				if (gl !== null && typeof gl.getExtension === "function") {
					const lose = gl.getExtension("WEBGL_lose_context");
					if (lose !== null) lose.loseContext();
				}
			} catch {
				out.webgl2 = false;
			}
			return out;
		}

		function installOptics() {
			const caps = probeOptics();
			let host = document.getElementById(OPTICS_ID);
			if (host === null) {
				host = document.createElement("div");
				host.id = OPTICS_ID;
				host.setAttribute("aria-hidden", "true");
				const grain = document.createElement("div");
				grain.className = "ink-grain";
				const vignette = document.createElement("div");
				vignette.className = "ink-vignette";
				host.appendChild(grain);
				host.appendChild(vignette);
				document.body.appendChild(host);
			}
			host.setAttribute("data-ink-optics", caps.tier);
			host.style.setProperty("--ink-grain-url", grainUrl());
			host.dataset.inkWebgpu = String(caps.webgpu);
			host.dataset.inkWebgl2 = String(caps.webgl2);

			return () => {
				if (host !== null && host.parentNode !== null) host.parentNode.removeChild(host);
			};
		}

		/* ------------------------------------------------------------------ *
		 * 组件：墨光状态带
		 * ------------------------------------------------------------------ */

		/* 一次性探测 WebGPU adapter：结果既写进 DOM，也直接显示在条上，
		 * 这样不用打开 DevTools 就能知道样式层够不够格上 WebGPU。
		 * 1.6s 超时；不支持时立即返回，不阻塞渲染。 */
		function probeAdapter() {
			let gpu = null;
			try {
				gpu = typeof navigator !== "undefined" ? navigator.gpu : null;
			} catch {
				gpu = null;
			}
			if (gpu === null || gpu === undefined || typeof gpu.requestAdapter !== "function") {
				return Promise.resolve("none");
			}
			const timeout = new Promise((resolve) => {
				setTimeout(() => resolve(null), 1600);
			});
			const request = Promise.resolve()
				.then(() => gpu.requestAdapter({ powerPreference: "high-performance" }))
				.catch(() => null);
			return Promise.race([request, timeout]).then((adapter) => (adapter ? "ok" : "none"));
		}

		const CELLS = 12;

		function prefersReducedMotion() {
			try {
				return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
			} catch {
				return false;
			}
		}

		function InkBand() {
			const [pulse, setPulse] = React.useState(false);
			const [adapter, setAdapter] = React.useState("checking");
			const btnRef = React.useRef(null);

			/* 只探一次；卸载后不再写状态。 */
			React.useEffect(() => {
				let alive = true;
				probeAdapter().then((result) => {
					if (!alive) return;
					setAdapter(result);
					const host = document.getElementById(OPTICS_ID);
					if (host !== null) host.dataset.inkWebgpuAdapter = result;
				});
				return () => {
					alive = false;
				};
			}, []);

			/* 阶梯点亮是瞬态：自己走回静息。 */
			React.useEffect(() => {
				if (!pulse) return undefined;
				const timer = setTimeout(() => setPulse(false), 900);
				return () => clearTimeout(timer);
			}, [pulse]);

			/* 签名动效：只动 transform / opacity，监听器与动画在 cleanup 里收回。 */
			React.useEffect(() => {
				const btn = btnRef.current;
				if (btn === null) return undefined;
				const sweep = btn.querySelector(".ink-sweep");
				if (sweep === null) return undefined;

				let anim = null;
				let press = null;
				const onDown = () => {
					if (prefersReducedMotion()) return;
					if (anim !== null) anim.cancel();
					if (press !== null) press.cancel();
					anim = sweep.animate(
						[
							{ transform: "translateX(-100%)", opacity: 0 },
							{ transform: "translateX(-40%)", opacity: 0.9, offset: 0.42 },
							{ transform: "translateX(100%)", opacity: 0 },
						],
						{ duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)" },
					);
					press = btn.animate(
						[{ transform: "scale(0.965)" }, { transform: "scale(1)" }],
						{ duration: 180, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
					);
				};

				btn.addEventListener("pointerdown", onDown);
				return () => {
					btn.removeEventListener("pointerdown", onDown);
					if (anim !== null) anim.cancel();
					if (press !== null) press.cancel();
				};
			}, []);

			const cells = [];
			for (let i = 0; i < CELLS; i += 1) {
				cells.push(
					h("span", {
						key: i,
						className: "ink-cell",
						style: { transitionDelay: (pulse ? i * 18 : (CELLS - 1 - i) * 14) + "ms" },
					}),
				);
			}

			const chipState = adapter === "ok" ? "yes" : adapter === "checking" ? "idle" : "no";
			const chipText =
				adapter === "checking" ? "webgpu …" : adapter === "ok" ? "webgpu ✓" : "webgpu ✗";

			return h(
				"div",
				{ "data-ink-band": "", "data-phase": pulse ? "running" : "idle" },
				h("span", { className: "ink-cells" }, cells),
				h(
					"span",
					{ className: "ink-label" },
					"样式层 ",
					h("b", null, adapter === "ok" ? "WebGPU" : "CSS"),
				),
				h("span", { className: "ink-grow" }),
				h(
					"span",
					{
						className: "ink-chip",
						"data-state": chipState,
						title: "navigator.gpu.requestAdapter()",
					},
					chipText,
				),
				h("span", { className: "ink-grow" }),
				h(
					"button",
					{
						ref: btnRef,
						type: "button",
						className: "ink-btn",
						onClick: () => setPulse(true),
					},
					h("span", { key: "sweep", className: "ink-sweep" }),
					"演示",
				),
			);
		}

		/* ------------------------------------------------------------------ *
		 * 插件
		 * ------------------------------------------------------------------ */

		const inject = ["slots", "theme"];

		function apply(ctx) {
			/* 令牌层：明暗成对，跟随系统切换，不需要额外监听。 */
			ctx.effect(() => ctx.theme.overrideTokens(SOURCE, TOKENS));

			/* 自持样式 + 光学层：随 entry 卸载一起摘掉，不留残渣。 */
			ctx.effect(() => {
				const removeStyle = installStyle();
				const removeOptics = installOptics();
				return () => {
					removeOptics();
					removeStyle();
				};
			});

			/* 状态带：槽位由 conversation.composer.bar 声明，必须走 inject 等声明就位；
			   注册失败也不能连累主题层，因此单独包一层。 */
			ctx.effect(() => {
				try {
					return ctx.slots.inject("conversation.composer.dock", () =>
						ctx.slots.register(
							{
								name: "conversation.composer.dock",
								id: "ink-light-band",
								order: 50,
							},
							InkBand,
						),
					);
				} catch (error) {
					console.warn("[ink-light] composer.dock 注册失败，仅保留令牌层：", error);
					return () => {};
				}
			});
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	},
});
