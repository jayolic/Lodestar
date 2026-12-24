"use client";

import type { TelemetrySnapshot } from "@/lib/telemetry-types";

export function TelemetryReadout({ snapshot }: { snapshot: TelemetrySnapshot | null }) {
  if (!snapshot) {
    return <p className="text-sm text-cyan-50/65">Telemetry is off.</p>;
  }
  if (!snapshot.connected) {
    return <p className="text-sm text-amber-100">{snapshot.error ?? "Telemetry is not connected."}</p>;
  }

  const rows = [
    ["Pilot", snapshot.player],
    ["Where", snapshot.location],
    ["Ship", snapshot.vehicle],
    ["Speed", snapshot.speed != null ? `${Math.round(snapshot.speed)} m/s` : null],
    ["Shields", percent(snapshot.shield)],
    ["Hull", percent(snapshot.hull)],
    ["Quantum", [snapshot.quantum, snapshot.quantumDestination].filter(Boolean).join(" · ") || null],
    ["Contract", snapshot.trackedContract],
    ["Objective", snapshot.trackedObjective],
    ["Health", percent(snapshot.health)],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-cyan-50/55">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function percent(value: number | null): string | null {
  if (value == null) return null;
  return `${Math.round(value * 100)}%`;
}
