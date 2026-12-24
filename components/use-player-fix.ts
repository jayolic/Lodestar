"use client";

import { useEffect, useState } from "react";
import { fixFromTelemetry, latestPlayerFix, type PlayerFix } from "@/lib/locate";
import type { TelemetrySnapshot } from "@/lib/telemetry-types";

export function usePlayerFix(): PlayerFix | null {
  const [fix, setFix] = useState<PlayerFix | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      try {
        const response = await fetch("/api/telemetry");
        const telemetry = (await response.json()) as TelemetrySnapshot;
        if (telemetry.connected && telemetry.location) {
          if (!cancelled) setFix(fixFromTelemetry(telemetry.location, telemetry.updatedAt));
          return;
        }
      } catch {
        // Telemetry is optional. Game.log is the usual source.
      }

      const snapshot = await window.lodestar?.getLogSnapshot?.();
      if (cancelled) return;
      setFix(snapshot?.text ? latestPlayerFix(snapshot.text) : null);
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return fix;
}
