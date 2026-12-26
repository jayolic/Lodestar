"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LodestarMark } from "@/components/lodestar-mark";
import { listenWidgetVisibility, syncOverlayWindows } from "@/components/sync-overlay-windows";
import {
  OVERLAY_HOTKEY,
  defaultOverlayState,
  readOverlayState,
  saveOverlayState,
  type OverlayState,
} from "@/lib/overlay-state";

const SERVER_OVERLAY = defaultOverlayState();

let cachedOverlay = SERVER_OVERLAY;
let cachedOverlayRaw = "";

function readClientOverlay() {
  const raw = window.localStorage.getItem("lodestar.overlay.v1") ?? "";
  if (raw === cachedOverlayRaw) return cachedOverlay;
  cachedOverlayRaw = raw;
  cachedOverlay = readOverlayState();
  return cachedOverlay;
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("lodestar-overlay", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("lodestar-overlay", onStoreChange);
  };
}

export function OverlayConsole() {
  const overlay = useSyncExternalStore(subscribe, readClientOverlay, () => SERVER_OVERLAY);
  const [logNote, setLogNote] = useState("Looking for Game.log…");
  const [hotkeyNote, setHotkeyNote] = useState("");
  const [minimizedWindows, setMinimizedWindows] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const status = await window.lodestar?.getWatchStatus?.();
      if (cancelled) return;
      setLogNote(status ? `Reading ${status.path}` : "Game.log was not found yet. Start Star Citizen, or open the log from the main window.");
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    syncOverlayWindows(overlay.widgets, overlay.clickThrough);
  }, [overlay]);

  useEffect(() => listenWidgetVisibility(), []);

  useEffect(() => {
    const desktop = window.lodestar;
    if (!desktop?.listMinimizedWindows) return;
    void desktop.listMinimizedWindows().then((windows) => {
      if (Array.isArray(windows)) setMinimizedWindows(windows);
    });
    return desktop.onMinimizedWindows?.((windows) => {
      if (Array.isArray(windows)) setMinimizedWindows(windows);
    });
  }, []);

  function update(next: OverlayState) {
    saveOverlayState(next);
    syncOverlayWindows(next.widgets, next.clickThrough);
  }

  return (
    <div className="mx-auto h-dvh max-w-xl overflow-auto bg-[#070b10] px-4 py-4 text-[#e7eef3]">
      <div className="flex items-center gap-3">
        <LodestarMark className="size-9" />
        <div>
          <p className="font-mono text-[10px] tracking-[0.22em] text-cyan-200/70 uppercase">Overlay</p>
          <h1 className="text-lg leading-none font-semibold">Lodestar</h1>
        </div>
      </div>
      <p className="mt-3 text-sm leading-6 text-cyan-50/70">
        {OVERLAY_HOTKEY} opens this panel while you fly. F7 opens the main Lodestar window when it is closed or hidden, and minimizes it when it is already open. Each widget is its own small window, so the desktop stays usable around them.
      </p>

      <section className="mt-4 rounded-2xl border border-cyan-100/15 bg-white/[0.03] p-3">
        <h2 className="text-sm font-medium">Basics</h2>
        <label className="mt-3 block text-sm">
          Widget opacity
          <input
            className="mt-2 w-full"
            type="range"
            min={45}
            max={100}
            value={Math.round(overlay.opacity * 100)}
            onChange={(event) => update({ ...overlay, opacity: Number(event.target.value) / 100 })}
          />
        </label>
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          Lock positions
          <input
            type="checkbox"
            checked={overlay.locked}
            onChange={(event) => update({ ...overlay, locked: event.target.checked })}
          />
        </label>
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          Click-through while flying
          <input
            type="checkbox"
            checked={overlay.clickThrough}
            onChange={(event) => update({ ...overlay, clickThrough: event.target.checked })}
          />
        </label>
        <p className="mt-1 text-xs text-cyan-50/55">
          When the overlay editor is closed, clicks pass through the widgets to the game. Open F6 to move or hide a widget. F6 and F7 stay the overlay and main-window keys.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            className="rounded-full border border-cyan-100/20 px-3 py-1 text-xs"
            onClick={() => update(defaultOverlayState())}
          >
            Reset layout
          </button>
          <button
            className="rounded-full border border-cyan-100/20 px-3 py-1 text-xs"
            onClick={() => void window.lodestar?.showMain?.()}
          >
            Open main window
          </button>
          <button
            className="rounded-full border border-cyan-100/20 px-3 py-1 text-xs"
            onClick={() => void window.lodestar?.quitApp?.()}
          >
            Quit Lodestar
          </button>
        </div>
        <p className="mt-2 text-xs text-cyan-50/55">{logNote}</p>
      </section>

      <section className="mt-4">
        <h2 className="text-sm font-medium">Widgets</h2>
        {hotkeyNote ? <p className="mt-1 text-xs text-amber-100">{hotkeyNote}</p> : null}
        <ul className="mt-2 space-y-2">
          {overlay.widgets.map((widget) => (
            <li key={widget.id} className="flex items-center gap-2 rounded-xl border border-cyan-100/10 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{widget.title}</p>
                <p className="text-[11px] text-cyan-50/50">
                  {widget.visible ? (widget.minimized ? "Minimized" : "On screen") : "Hidden"}
                </p>
              </div>
              <button
                className="rounded-full border border-cyan-100/20 px-2 py-1 text-[11px]"
                onClick={() =>
                  update({
                    ...overlay,
                    widgets: overlay.widgets.map((item) =>
                      item.id === widget.id ? { ...item, visible: true, minimized: !item.minimized } : item,
                    ),
                  })
                }
              >
                {widget.minimized ? "Expand" : "Minimize"}
              </button>
              <input
                className="w-16 rounded-md border border-cyan-100/20 bg-transparent px-1 py-1 text-[11px]"
                value={widget.hotkey}
                placeholder="F8-F12"
                aria-label={`${widget.title} hotkey`}
                onChange={(event) => {
                  const next = event.target.value.toUpperCase().replace(/[^F0-9]/g, "");
                  const allowed = next === "" || /^F(8|9|1[0-2])$/.test(next);
                  const taken = next !== "" && overlay.widgets.some((item) => item.id !== widget.id && item.hotkey === next);
                  if (taken) {
                    setHotkeyNote(`${next} is already used by another widget.`);
                    return;
                  }
                  setHotkeyNote("");
                  const hotkey = allowed ? next : widget.hotkey;
                  update({
                    ...overlay,
                    widgets: overlay.widgets.map((item) => (item.id === widget.id ? { ...item, hotkey } : item)),
                  });
                }}
              />
              <button
                className={`rounded-full px-2 py-1 text-[11px] ${widget.visible ? "bg-cyan-200 text-[#071016]" : "border border-cyan-100/20"}`}
                onClick={() =>
                  update({
                    ...overlay,
                    widgets: overlay.widgets.map((item) =>
                      item.id === widget.id ? { ...item, visible: !item.visible, minimized: false } : item,
                    ),
                  })
                }
              >
                {widget.visible ? "Hide" : "Show"}
              </button>
            </li>
          ))}
        </ul>
      </section>
      {minimizedWindows.length > 0 ? (
        <section className="mt-4 rounded-2xl border border-cyan-100/15 bg-white/[0.03] p-3">
          <h2 className="text-sm font-medium">Minimized windows</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {minimizedWindows.map((item) => (
              <button
                key={item.id}
                type="button"
                className="rounded-sm border border-cyan-200/25 px-2 py-1 text-xs hover:bg-white/10"
                onClick={() => void window.lodestar?.restoreLodestarWindow?.(item.id)}
              >
                Restore {item.title}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
