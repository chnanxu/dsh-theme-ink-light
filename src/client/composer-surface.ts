import { effect, surface } from "vgpu";
import type { Effect, Frame, Gpu, Surface } from "vgpu";

import type { Season } from "./season";
import { composerMaterialShader } from "./shaders/composer.generated";
import { seasonAccent } from "./tokens";

const SEASON_INDEX: Record<Season, number> = { spring: 0, summer: 1, autumn: 2, winter: 3 };
const TEXT_INSET = 16;

export function createComposerSurface() {
  const canvas = document.createElement("canvas");
  canvas.dataset.sijiComposerCanvas = "";
  canvas.setAttribute("aria-hidden", "true");

  let card: HTMLElement | null = null;
  let target: Surface | null = null;
  let shader: Effect | null = null;
  let detach: (() => void) | null = null;
  let focus = 0;
  let focusTarget = 0;
  let lightX = 0.28;
  let lightY = 0;
  let lightTargetX = 0.28;
  let lightTargetY = 0;
  let radius = 18;
  let width = 1;
  let height = 1;
  let disposed = false;
  let lastSeason: Season | null = null;
  let lastDark = false;
  const params = {
    viewport: [1, 1, 1, 0],
    state: [0, 0, 0, 1],
    tint: [0, 0, 0, 1],
    shape: [18, TEXT_INSET, 0.28, 0],
  };
  const bindings = { params };

  const unmount = () => {
    detach?.();
    detach = null;
    card = null;
    canvas.remove();
  };

  const sync = () => {
    if (!card?.isConnected) return false;
    width = card.clientWidth;
    height = card.clientHeight;
    return canvas.isConnected && width > 0 && height > 0;
  };

  return {
    canvas,
    mount(host: HTMLElement, onInteraction: () => void) {
      unmount();
      card = host;
      radius = Number.parseFloat(getComputedStyle(host).borderTopLeftRadius) || 18;
      params.shape[0] = radius;
      focus = host.matches(":focus-within") ? 1 : 0;
      focusTarget = focus;
      lightX = lightTargetX = 0.28;
      lightY = lightTargetY = 0;
      host.append(canvas);
      const update = () => {
        if (card !== host) return;
        focusTarget = host.matches(":focus-within") ? 1 : 0;
        onInteraction();
      };
      const onFocusOut = () => queueMicrotask(update);
      const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        const rect = host.getBoundingClientRect();
        lightTargetX = Math.max(
          0,
          Math.min(1, (event.clientX - rect.left) / Math.max(rect.width, 1)),
        );
        lightTargetY = Math.max(
          0,
          Math.min(1, (event.clientY - rect.top) / Math.max(rect.height, 1)),
        );
      };
      const onPointerLeave = () => {
        lightTargetX = 0.28;
        lightTargetY = 0;
      };
      host.addEventListener("focusin", update);
      host.addEventListener("focusout", onFocusOut);
      host.addEventListener("pointermove", onPointerMove, { passive: true });
      host.addEventListener("pointerleave", onPointerLeave);
      detach = () => {
        host.removeEventListener("focusin", update);
        host.removeEventListener("focusout", onFocusOut);
        host.removeEventListener("pointermove", onPointerMove);
        host.removeEventListener("pointerleave", onPointerLeave);
      };
      sync();
    },
    unmount,
    sync,
    async prepare(gpu: Gpu) {
      const preparedTarget = surface(gpu, canvas, {
        alphaMode: "premultiplied",
        clearColor: [0, 0, 0, 0],
        dpr: [1, 2],
        label: "siji-composer",
      });
      target = preparedTarget;
      const preparedShader = effect(gpu, composerMaterialShader, {
        label: "siji-composer-material",
        blend: "premultiplied",
      });
      shader = preparedShader;
      await preparedShader.compile(preparedTarget);
      if (disposed) {
        preparedShader.dispose();
        preparedTarget.dispose();
        shader = null;
        target = null;
      }
    },
    draw(f: Frame, season: Season, dark: boolean, seconds: number, reduced: boolean) {
      if (!target || !shader || !sync()) return;
      focus = reduced ? focusTarget : focus + (focusTarget - focus) * 0.35;
      lightX = reduced ? 0.28 : lightX + (lightTargetX - lightX) * 0.2;
      lightY = reduced ? 0 : lightY + (lightTargetY - lightY) * 0.2;
      if (lastSeason !== season || lastDark !== dark) {
        const accent = seasonAccent(season, dark);
        params.tint[0] = accent[0];
        params.tint[1] = accent[1];
        params.tint[2] = accent[2];
        lastSeason = season;
        lastDark = dark;
      }
      params.viewport[0] = width;
      params.viewport[1] = height;
      params.viewport[2] = target.dpr;
      params.viewport[3] = seconds;
      params.state[0] = focus;
      params.state[1] = dark ? 1 : 0;
      params.state[2] = SEASON_INDEX[season];
      params.state[3] = reduced ? 0 : 1;
      params.shape[2] = lightX;
      params.shape[3] = lightY;
      shader.set(bindings);
      f.pass(target, shader);
    },
    dispose() {
      disposed = true;
      unmount();
      shader?.dispose();
      shader = null;
      target?.dispose();
      target = null;
    },
  };
}
