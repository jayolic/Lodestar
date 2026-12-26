"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LinkedAnchor } from "@/components/linked-tool";
import { hologramBodyText, hologramFrameCropped, hologramFrameFailed } from "@/lib/hologram-frame";
import { hologramFrameSrc, resolveShipVisual } from "@/lib/ship-visual";

const DESKTOP_WIDTH = 1440;
const DESKTOP_HEIGHT = 900;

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
  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => setScale(Math.min(1, Math.max(host.clientWidth, 280) / DESKTOP_WIDTH));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, [frameSrc]);

  useEffect(() => {
    if (!frameSrc || ready || failed) return;
    let seenAt = 0;
    const timer = window.setInterval(() => {
      let doc: Document | null = null;
      try {
        doc = frameRef.current?.contentDocument ?? null;
      } catch {
        doc = null;
      }
      const canvas = doc?.querySelector("canvas");
      const bodyText = hologramBodyText(doc);
      if (hologramFrameFailed(bodyText, Boolean(canvas))) {
        setFailed(true);
        return;
      }
      const cropped = Boolean(doc && canvas && hologramFrameCropped(bodyText, canvas.width));
      if (!cropped) {
        seenAt = 0;
        return;
      }
      if (!seenAt) seenAt = Date.now();
      if (Date.now() - seenAt >= 1800) setReady(true);
    }, 300);
    const timeout = window.setTimeout(() => setReady(true), 45000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(timeout);
    };
  }, [failed, frameSrc, ready]);

  if (!visual.pageUrl || !frameSrc) {
    return (
      <div className="flex min-h-[280px] flex-col justify-center rounded-sm border border-cyan-300/20 bg-[#04090e] px-3 py-4">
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

  const shownScale = ready ? scale : 1;

  return (
    <div className="flex min-h-0 flex-col">
      <div
        ref={hostRef}
        className="relative w-full rounded-sm border border-cyan-300/20 bg-[#04090e]"
        style={{
          height: Math.max(280, Math.round(DESKTOP_HEIGHT * scale)),
          overflow: ready ? "hidden" : "visible",
        }}
      >
        <iframe
          ref={frameRef}
          title={`Official RSI hologram for ${visual.name}`}
          src={frameSrc}
          width={DESKTOP_WIDTH}
          height={DESKTOP_HEIGHT}
          className="border-0 bg-[#04090e]"
          style={
            ready
              ? {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: DESKTOP_WIDTH,
                  height: DESKTOP_HEIGHT,
                  transform: `scale(${shownScale})`,
                  transformOrigin: "top left",
                }
              : {
                  position: "fixed",
                  top: 0,
                  left: 0,
                  width: DESKTOP_WIDTH,
                  height: DESKTOP_HEIGHT,
                  opacity: 0,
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
