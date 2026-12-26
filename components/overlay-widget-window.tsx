"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { LodestarMark } from "@/components/lodestar-mark";
import { WidgetBody } from "@/components/overlay-stage";
import { listenWidgetVisibility, syncOverlayWindows } from "@/components/sync-overlay-windows";
import { parseGameLog } from "@/lib/gamelog";
import { defaultOverlayState, readOverlayState, saveOverlayState, type OverlayWidget } from "@/lib/overlay-state";
import { applyLogEvents, resetLogSession } from "@/lib/session-log";
import { loadState, readSavedRaw } from "@/lib/storage";
import type { AcceptedContract, OwnedBlueprint } from "@/lib/types";

const EMPTY_SAVE = { owned: [] as OwnedBlueprint[], contracts: [] as AcceptedContract[], showUnreleased: false };
const SERVER_OVERLAY = defaultOverlayState();
let cachedSave = EMPTY_SAVE;
let cachedRaw = "";
let cachedOverlay = SERVER_OVERLAY;
let cachedOverlayRaw = "";

function subscribeSave(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  const timer = window.setInterval(onStoreChange, 1200);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.clearInterval(timer);
  };
}

function readSave() {
  const raw = readSavedRaw();
  if (raw === cachedRaw) return cachedSave;
  cachedRaw = raw;
  cachedSave = loadState();
  return cachedSave;
}

function subscribeOverlay(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("lodestar-overlay", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("lodestar-overlay", onStoreChange);
  };
}

function readOverlay() {
  const raw = window.localStorage.getItem("lodestar.overlay.v1") ?? "";
  if (raw === cachedOverlayRaw) return cachedOverlay;
  cachedOverlayRaw = raw;
  cachedOverlay = readOverlayState();
  return cachedOverlay;
}

export function OverlayWidgetRoute() {
  const id = useSearchParams().get("id") ?? "";
  return <OverlayWidgetWindow id={id} />;
}

export function OverlayWidgetWindow({ id }: { id: string }) {
  const saved = useSyncExternalStore(subscribeSave, readSave, () => EMPTY_SAVE);
  const overlay = useSyncExternalStore(subscribeOverlay, readOverlay, () => SERVER_OVERLAY);
  const widget = overlay.widgets.find((item) => item.id === id) ?? null;
  const card = useRef<HTMLElement>(null);
  const drag = useRef<{ dx: number; dy: number; originX: number; originY: number } | null>(null);
  const [maximized, setMaximized] = useState(false);

  useLayoutEffect(() => {
    document.documentElement.classList.add("overlay-desktop");
    document.body.classList.add("overlay-desktop");
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);

  useEffect(() => {
    syncOverlayWindows(overlay.widgets, overlay.clickThrough);
  }, [overlay]);

  useEffect(() => listenWidgetVisibility(), []);

  useEffect(() => {
    const desktop = window.lodestar;
    if (!desktop) return;
    let cancelled = false;
    const stop = desktop.onLogChunk((chunk) => {
      if (chunk.reset) {
        resetLogSession();
        return;
      }
      const events = parseGameLog(chunk.text);
      if (events.length > 0) applyLogEvents(events);
    });
    void desktop.getLogSnapshot().then((snapshot) => {
      if (cancelled || !snapshot?.text) return;
      resetLogSession();
      const events = parseGameLog(snapshot.text);
      if (events.length > 0) applyLogEvents(events);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  useEffect(() => {
    const node = card.current;
    if (!node || !widget) return;
    const report = () => {
      if (maximized) return;
      void window.lodestar?.resizeOverlayWindow?.(widget.id, Math.ceil(node.getBoundingClientRect().height));
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(node);
    return () => observer.disconnect();
  }, [widget, maximized]);

  function patch(next: Partial<OverlayWidget>) {
    if (!widget) return;
    const widgets = overlay.widgets.map((item) => (item.id === widget.id ? { ...item, ...next } : item));
    saveOverlayState({ ...overlay, widgets });
    syncOverlayWindows(widgets, overlay.clickThrough);
  }

  if (!widget || !widget.visible) {
    return <div className="h-dvh bg-transparent" />;
  }

  return (
    <section
      ref={card}
      className="overflow-hidden rounded-2xl border border-cyan-100/20 text-[#e7eef3]"
      style={{ background: `rgba(8, 16, 22, ${overlay.opacity})` }}
    >
      <header
        className={`flex items-center gap-2 px-3 py-2 ${overlay.locked ? "" : "cursor-grab active:cursor-grabbing"}`}
        onPointerDown={(event) => {
          if (overlay.locked || event.button !== 0) return;
          if ((event.target as HTMLElement).closest("button")) return;
          drag.current = {
            dx: event.screenX - window.screenX,
            dy: event.screenY - window.screenY,
            originX: window.screenX - widget.x,
            originY: window.screenY - widget.y,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const screenX = event.screenX - drag.current.dx;
          const screenY = event.screenY - drag.current.dy;
          void window.lodestar?.moveOverlayWindow?.(widget.id, screenX, screenY);
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          const screenX = event.screenX - drag.current.dx;
          const screenY = event.screenY - drag.current.dy;
          patch({ x: screenX - drag.current.originX, y: screenY - drag.current.originY });
          drag.current = null;
        }}
      >
        <LodestarMark className="size-4" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{widget.title}</h2>
        <button
          className="rounded-md px-1.5 text-xs text-cyan-50/70 hover:bg-white/10"
          onClick={() => patch({ minimized: !widget.minimized })}
        >
          {widget.minimized ? "Show" : "Min"}
        </button>
        <button
          className="rounded-md px-1.5 text-xs text-cyan-50/70 hover:bg-white/10"
          onClick={() => {
            void window.lodestar?.toggleOverlayMaximize?.(widget.id).then((next) => {
              if (typeof next === "boolean") setMaximized(next);
            });
          }}
        >
          {maximized ? "Restore" : "Max"}
        </button>
        <button
          className="rounded-md px-1.5 text-xs text-cyan-50/70 hover:bg-white/10"
          onClick={() => patch({ visible: false, minimized: false })}
        >
          Hide
        </button>
      </header>
      {widget.minimized ? null : (
        <div className="max-h-[70vh] overflow-auto px-3 pb-3">
          <WidgetBody id={widget.id} contracts={saved.contracts} owned={saved.owned} />
        </div>
      )}
    </section>
  );
}
