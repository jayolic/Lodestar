import { readOverlayState, saveOverlayState, type OverlayWidget } from "@/lib/overlay-state";

export function syncOverlayWindows(widgets: OverlayWidget[], clickThrough = false) {
  if (!window.lodestar?.syncOverlayWindows) return;
  void window.lodestar.syncOverlayWindows(
    widgets.map((widget) => ({
      id: widget.id,
      visible: widget.visible,
      minimized: widget.minimized,
      x: widget.x,
      y: widget.y,
      width: widget.width,
      hotkey: widget.hotkey,
    })),
    clickThrough,
  );
}

export function applyWidgetVisibility(id: string, visible: boolean) {
  const overlay = readOverlayState();
  saveOverlayState({
    ...overlay,
    widgets: overlay.widgets.map((widget) => (widget.id === id ? { ...widget, visible, minimized: false } : widget)),
  });
}

export function listenWidgetVisibility() {
  const desktop = window.lodestar;
  if (!desktop?.onWidgetVisibility) return () => undefined;
  return desktop.onWidgetVisibility(({ id, visible }) => applyWidgetVisibility(id, visible));
}
