import { COMMUNITY_TOOLS } from "@/lib/tools";

export const OVERLAY_KEY = "lodestar.overlay.v1";
export const OVERLAY_HOTKEY = "F6";

export type OverlayWidget = {
  id: string;
  title: string;
  visible: boolean;
  minimized: boolean;
  x: number;
  y: number;
  width: number;
  hotkey: string;
};

export type OverlayState = {
  opacity: number;
  locked: boolean;
  clickThrough: boolean;
  widgets: OverlayWidget[];
};

const BUILTIN: { id: string; title: string; visible: boolean; width: number }[] = [
  { id: "contracts", title: "Contracts", visible: true, width: 320 },
  { id: "ship", title: "Ship", visible: true, width: 280 },
  { id: "trade", title: "Trade", visible: false, width: 300 },
  { id: "map", title: "Starmap", visible: false, width: 360 },
  { id: "spotify", title: "Spotify", visible: true, width: 280 },
];

export function defaultOverlayState(): OverlayState {
  const widgets: OverlayWidget[] = [];
  let y = 24;
  for (const item of BUILTIN) {
    widgets.push({
      id: item.id,
      title: item.title,
      visible: item.visible,
      minimized: false,
      x: 24,
      y,
      width: item.width,
      hotkey: "",
    });
    if (item.visible) y += 220;
  }
  COMMUNITY_TOOLS.forEach((tool, index) => {
    widgets.push({
      id: `tool:${tool.id}`,
      title: tool.name,
      visible: false,
      minimized: false,
      x: 380 + (index % 3) * 250,
      y: 24 + Math.floor(index / 3) * 150,
      width: 230,
      hotkey: "",
    });
  });
  return { opacity: 0.92, locked: false, clickThrough: false, widgets };
}

export function readOverlayState(): OverlayState {
  const fallback = defaultOverlayState();
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(OVERLAY_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OverlayState>;
    const saved = new Map((parsed.widgets ?? []).map((widget) => [widget.id, widget]));
    return {
      opacity: clamp(parsed.opacity ?? fallback.opacity, 0.45, 1),
      locked: parsed.locked === true,
      clickThrough: parsed.clickThrough === true,
      widgets: fallback.widgets.map((widget) => {
        const next = saved.get(widget.id);
        if (!next) return widget;
        return {
          ...widget,
          visible: next.visible === true,
          minimized: next.minimized === true,
          x: Number.isFinite(next.x) ? next.x : widget.x,
          y: Number.isFinite(next.y) ? next.y : widget.y,
          width: Number.isFinite(next.width) ? next.width : widget.width,
          hotkey: typeof next.hotkey === "string" && /^F(8|9|1[0-2])$/.test(next.hotkey) ? next.hotkey : "",
        };
      }),
    };
  } catch {
    return fallback;
  }
}

export function saveOverlayState(state: OverlayState) {
  window.localStorage.setItem(OVERLAY_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event("lodestar-overlay"));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
