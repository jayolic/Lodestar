"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LinkedAnchor } from "@/components/linked-tool";
import { resolveShipVisual } from "@/lib/ship-visual";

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
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => setScale(Math.min(1, Math.max(host.clientWidth, 320) / DESKTOP_WIDTH));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, [visual.pageUrl]);

  if (!visual.pageUrl) {
    return (
      <div className="flex min-h-[280px] flex-col justify-center rounded-sm border border-cyan-300/20 bg-[#04090e] px-3 py-4">
        <p className="text-sm text-cyan-50">No official RSI ship page is mapped for {visual.name}.</p>
        <p className="mt-2 text-[11px] leading-4 text-cyan-50/55">
          Lodestar shows the official RSI page when one is mapped for the ship telemetry names.
        </p>
        <LinkedAnchor className="mt-3 text-xs text-cyan-100 underline" href="https://robertsspaceindustries.com/en/pledge/ships" name="RSI ships">
          RSI ships
        </LinkedAnchor>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div
        ref={hostRef}
        className="relative w-full overflow-hidden rounded-sm border border-cyan-300/20 bg-[#04090e]"
        style={{ height: Math.round(DESKTOP_HEIGHT * scale) }}
      >
        <iframe
          title={`Official RSI holoviewer for ${visual.name}`}
          src={visual.pageUrl}
          className="absolute top-0 left-0 border-0 bg-[#04090e]"
          style={{
            width: DESKTOP_WIDTH,
            height: DESKTOP_HEIGHT,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        />
      </div>
      <p className="mt-2 text-[11px] leading-4 text-cyan-50/55">
        Official RSI page for {visual.name}. Open Technical specs, wait for the hologram, then drag the ship to rotate it.
        Lodestar shows that page and does not download the mesh.
      </p>
    </div>
  );
}
