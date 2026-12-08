/**
 * 季节状态：唯一事实源。
 *
 * 主题令牌、输入框着色器、dock 胶囊都从这里读季节。持久化只存用户的选择
 *（auto / spring / summer / autumn / winter），实际季节由本地月份推导；
 * 手动锁定后不再跟随月份，直到用户切回「随四时」。
 */

export type Season = "spring" | "summer" | "autumn" | "winter";
export type SeasonMode = "auto" | Season;

export interface SeasonMeta {
  readonly key: Season;
  /** 单字季节名，dock 胶囊与菜单用。 */
  readonly label: string;
  /** 季节的视觉署名，不进入正文流。 */
  readonly name: string;
  readonly english: string;
  /** 该季的品牌色（亮色态）；暗色态见 tokens.ts。 */
  readonly brand: string;
  /** 月份区间，用于「随四时」。 */
  readonly months: readonly number[];
}

export const SEASON_ORDER = ["spring", "summer", "autumn", "winter"] as const;

export const SEASONS: Record<Season, SeasonMeta> = {
  spring: {
    key: "spring",
    label: "春",
    name: "砚池初雨",
    english: "First Rain",
    brand: "#4F7355",
    months: [3, 4, 5],
  },
  summer: {
    key: "summer",
    label: "夏",
    name: "星夜流萤",
    english: "Firefly Night",
    brand: "#2F6B6E",
    months: [6, 7, 8],
  },
  autumn: {
    key: "autumn",
    label: "秋",
    name: "枯笔金风",
    english: "Dry Brush",
    brand: "#96562F",
    months: [9, 10, 11],
  },
  winter: {
    key: "winter",
    label: "冬",
    name: "冻墨凝霜",
    english: "Frozen Ink",
    brand: "#4C6B85",
    months: [12, 1, 2],
  },
};

export const SEASON_CHANGE_EVENT = "siji:seasonchange";
const STORAGE_KEY = "siji.season";
const AUTO_TICK_MS = 60_000;

export interface SeasonState {
  readonly mode: SeasonMode;
  readonly season: Season;
  readonly meta: SeasonMeta;
  readonly auto: boolean;
}

export function isSeason(value: unknown): value is Season {
  return value === "spring" || value === "summer" || value === "autumn" || value === "winter";
}

export function parseSeasonMode(value: string | null | undefined): SeasonMode {
  return value === "auto" || isSeason(value) ? value : "auto";
}

/** 气象季节：3–5 春，6–8 夏，9–11 秋，12–2 冬。 */
export function seasonForMonth(month: number): Season {
  const normalized = ((((Math.trunc(month) - 1) % 12) + 12) % 12) + 1;
  if (normalized >= 3 && normalized <= 5) return "spring";
  if (normalized >= 6 && normalized <= 8) return "summer";
  if (normalized >= 9 && normalized <= 11) return "autumn";
  return "winter";
}

export function resolveSeason(mode: SeasonMode, date: Date = new Date()): Season {
  return mode === "auto" ? seasonForMonth(date.getMonth() + 1) : mode;
}

let initialized = false;
let installed = false;
let mode: SeasonMode = "auto";
let season: Season = "spring";
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<(state: SeasonState) => void>();

function readStoredMode(): SeasonMode {
  try {
    return parseSeasonMode(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return "auto";
  }
}

function persist(next: SeasonMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 隐私模式/配额满：选择只在本次会话生效。
  }
}

function currentState(): SeasonState {
  return { mode, season, meta: SEASONS[season], auto: mode === "auto" };
}

function writeDataset(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.sijiSeason = season;
  root.dataset.sijiSeasonMode = mode;
  root.dataset.sijiSeasonLabel = SEASONS[season].label;
}

function notify(): void {
  const state = currentState();
  writeDataset();
  for (const listener of listeners) listener(state);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SEASON_CHANGE_EVENT, { detail: state }));
  }
}

function apply(nextMode: SeasonMode, nextSeason: Season): void {
  mode = nextMode;
  season = nextSeason;
  persist(mode);
  notify();
  syncTimer();
}

function refreshAuto(): void {
  if (!initialized || mode !== "auto") return;
  const next = resolveSeason("auto");
  if (next !== season) apply("auto", next);
}

function syncTimer(): void {
  if (!installed || mode !== "auto") {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    return;
  }
  if (timer === null) timer = setInterval(refreshAuto, AUTO_TICK_MS);
}

function ensureInit(): void {
  if (initialized) return;
  initialized = true;
  mode = readStoredMode();
  season = resolveSeason(mode);
  writeDataset();
}

export function getSeasonState(): SeasonState {
  ensureInit();
  return currentState();
}

export function setSeasonMode(next: SeasonMode): void {
  ensureInit();
  const normalized = parseSeasonMode(next);
  apply(normalized, resolveSeason(normalized));
}

export function subscribeSeason(listener: (state: SeasonState) => void): () => void {
  ensureInit();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 只在浏览器 entry 里调用：负责 dataset、自动换季计时器与可见性补偿。 */
export function installSeason(): () => void {
  ensureInit();
  installed = true;
  writeDataset();
  syncTimer();

  const onVisibility = () => {
    if (document.visibilityState === "visible") refreshAuto();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    installed = false;
    document.removeEventListener("visibilitychange", onVisibility);
    syncTimer();
  };
}
