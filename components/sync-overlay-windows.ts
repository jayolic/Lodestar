import type { OverlayWidget } from "@/lib/overlay-state";

export function syncOverlayWindows(widgets: OverlayWidget[]) {
  if (!window.lodestar?.syncOverlayWindows) return;
  void window.lodestar.syncOverlayWindows(
    widgets.map((widget) => ({
      id: widget.id,
      visible: widget.visible,
      minimized: widget.minimized,
      x: widget.x,
      y: widget.y,
      width: widget.width,
    })),
  );
}
