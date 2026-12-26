"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LinkedAnchor } from "@/components/linked-tool";
import {
  hologramBodyText,
  hologramFrameCropped,
  hologramFrameFailed,
  hologramHostHeight,
} from "@/lib/hologram-frame";
import { hologramFrameSrc, resolveShipVisual } from "@/lib/ship-visual";

const DESKTOP_WIDTH = 1440;
const DESKTOP_HEIGHT = 900;

function frameDocument(frame: HTMLIFrameElement | null): Document | null {
  try {
    return frame?.contentDocument ?? null;
  } catch {
    return null;
  }
}

export function ShipViewer({
  vehicle,
  manufacturer,
  role,
  vehicleType,
  className,
}: {
  vehicle: string | null;
  manufacturer?: string | null;
  role?: string | null;
  vehicleType?: string | null;
  className?: string | null;
}) {
  const visual = useMemo(
    () => resolveShipVisual(vehicle, { manufacturer, role, vehicleType, className }),
    [vehicle, manufacturer, role, vehicleType, className],
  );
  const frameSrc = hologramFrameSrc(visual.pageUrl);
  const hostRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [host, setHost] = useState({ w: 320, h: 420 });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const update = () => setHost({ w: node.clientWidth, h: node.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [frameSrc]);

  useEffect(() => {
    if (!frameSrc || ready || failed) return;
    let seenAt = 0;
    const timer = window.setInterval(() => {
      const frame = frameRef.current;
      const doc = frameDocument(frame);
      const canvas = doc?.querySelector("canvas");
      const bodyText = hologramBodyText(doc);
      if (hologramFrameFailed(bodyText, Boolean(canvas))) {
        setFailed(true);
        return;
      }
      if (doc && !canvas) {
        const page = doc.querySelector('[data-rsi-component="ShipDetailPage"]') as HTMLElement | null;
        const host = doc.querySelector(".o-holoviewerOverview__holoviewer") as HTMLElement | null;
        const placeholder = doc.querySelector('[data-rsi-component="Holoviewer"]') as HTMLElement | null;
        for (const node of [page, host, placeholder]) {
          if (!node) continue;
          node.style.display = "block";
          node.style.width = "100%";
          node.style.minHeight = "480px";
          if (!node.children.length) node.style.height = "480px";
        }
        try {
          frame?.contentWindow?.scrollTo(0, 0);
        } catch {
          /* The RSI frame can still be attaching. */
        }
      }
      const hit = doc?.querySelector(".m-orbitControlHitzone");
      const cropped = Boolean(doc && canvas && hit && hologramFrameCropped(bodyText, canvas.width));
      if (!cropped) {
        seenAt = 0;
        return;
      }
      if (!seenAt) seenAt = Date.now();
      if (Date.now() - seenAt >= 1800) setReady(true);
    }, 300);
    const timeout = window.setTimeout(() => {
      const doc = frameDocument(frameRef.current);
      const canvas = doc?.querySelector("canvas");
      const hit = doc?.querySelector(".m-orbitControlHitzone");
      const bodyText = hologramBodyText(doc);
      if (canvas && hit && hologramFrameCropped(bodyText, canvas.width)) setReady(true);
      else setFailed(true);
    }, 45000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [failed, frameSrc, ready]);

  useEffect(() => {
    if (!ready) return;
    const fit = () => {
      const frame = frameRef.current;
      const doc = frameDocument(frame);
      const canvas = doc?.querySelector("canvas");
      if (!frame || !doc || !canvas) return;
      doc.documentElement.style.height = "100%";
      doc.body.style.height = "100%";
      doc.body.style.margin = "0";
      doc.body.style.overflow = "hidden";
      canvas.style.minHeight = "0px";
      canvas.style.pointerEvents = "auto";
      canvas.style.touchAction = "none";
      canvas.style.cursor = "grab";
      canvas.style.transform = "none";
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      let node: HTMLElement | null = canvas.parentElement;
      while (node && node !== doc.body) {
        node.style.minHeight = "0px";
        node.style.width = "100%";
        node.style.height = "100%";
        node.style.maxWidth = "none";
        node.style.maxHeight = "none";
        node = node.parentElement;
      }
      const viewer = (canvas.closest(".c-holoViewer") as HTMLElement | null) ?? canvas.parentElement;
      if (viewer) {
        viewer.style.position = "relative";
        viewer.style.width = "100%";
        viewer.style.height = "100%";
      }
      const hit = doc.querySelector(".m-orbitControlHitzone") as HTMLElement | null;
      if (hit) {
        hit.style.setProperty("display", "block", "important");
        hit.style.setProperty("position", "absolute", "important");
        hit.style.setProperty("inset", "0", "important");
        hit.style.setProperty("width", "100%", "important");
        hit.style.setProperty("height", "100%", "important");
        hit.style.setProperty("pointer-events", "auto", "important");
        hit.style.setProperty("touch-action", "none", "important");
        hit.style.cursor = "grab";
        hit.style.setProperty("z-index", "900", "important");
      }
      frame.contentWindow?.dispatchEvent(new Event("resize"));
    };
    fit();
    const first = window.setTimeout(fit, 400);
    const second = window.setTimeout(fit, 1400);
    const third = window.setTimeout(fit, 2800);
    const keep = window.setInterval(fit, 800);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(second);
      window.clearTimeout(third);
      window.clearInterval(keep);
    };
  }, [host.h, host.w, ready]);

  if (!visual.pageUrl || !frameSrc) {
    return (
      <div className="flex min-h-[420px] flex-col justify-center rounded-sm border border-cyan-300/20 bg-[#04090e] px-3 py-4">
        <p className="text-sm text-cyan-50">No official RSI hologram is mapped for {visual.name}.</p>
        <p className="mt-2 text-[11px] leading-4 text-cyan-50/55">
          Lodestar shows the official RSI hologram when one is mapped for the ship telemetry names.
        </p>
        <LinkedAnchor className="mt-3 text-xs text-cyan-100 underline" href="https://robertsspaceindustries.com/en/pledge/ships" name="RSI ships">
          RSI ships
        </LinkedAnchor>
      </div>
    );
  }

  const hostHeight = hologramHostHeight(host.w);

  return (
    <div className="flex min-h-0 flex-col">
      <div
        ref={hostRef}
        className="relative w-full overflow-hidden rounded-sm border border-cyan-300/20 bg-[#04090e]"
        style={{ height: hostHeight }}
      >
        <iframe
          ref={frameRef}
          title={`Official RSI hologram for ${visual.name}`}
          src={frameSrc}
          tabIndex={-1}
          width={ready ? Math.max(host.w, 280) : DESKTOP_WIDTH}
          height={ready ? Math.max(host.h, 240) : DESKTOP_HEIGHT}
          className="border-0 bg-[#04090e]"
          style={
            ready
              ? {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  transform: "none",
                  pointerEvents: "auto",
                }
              : {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: DESKTOP_WIDTH,
                  height: DESKTOP_HEIGHT,
                  opacity: 0.01,
                  pointerEvents: "none",
                  transform: "none",
                }
          }
        />
        {ready ? null : (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#04090e] px-3 text-center text-xs text-cyan-50/70">
            {failed ? "The official RSI hologram could not be loaded." : "Loading the official RSI hologram."}
          </div>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-4 text-cyan-50/55">
        Official RSI hologram for {visual.name}. Drag the ship to rotate it. Lodestar does not download the mesh.
      </p>
    </div>
  );
}
