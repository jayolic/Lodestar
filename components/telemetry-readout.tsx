"use client";

import { useLocale } from "@/components/locale-provider";
import type { TelemetrySnapshot } from "@/lib/telemetry-types";
import type { MessageKey } from "@/lib/messages";

const POWER_LABEL: Record<string, MessageKey> = {
  powerplants: "powerplants",
  engines: "engines",
  weapons: "weapons",
  coolers: "coolers",
  lifeSupport: "lifeSupport",
  gravityGenerators: "gravityGenerators",
  sensors: "sensors",
  shieldGenerators: "shieldGenerators",
  shieldEmitters: "shieldEmitters",
};

export function TelemetryReadout({ snapshot }: { snapshot: TelemetrySnapshot | null }) {
  const { t } = useLocale();
  const live = snapshot?.connected === true;

  return (
    <div className="space-y-3">
      {!snapshot ? <p className="text-sm text-cyan-50/65">{t("telemetryOff")}</p> : null}
      {snapshot && !snapshot.connected ? (
        <p className="text-sm text-amber-100">{snapshot.error ?? t("telemetryDisconnected")}</p>
      ) : null}

      <section className="rounded-lg border border-cyan-200/15 p-3">
        <h3 className="text-sm font-medium">{t("currentShip")}</h3>
        {live && snapshot.vehicle ? (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <Row label={t("ship")} value={snapshot.vehicle} />
            <Row label={t("manufacturer")} value={snapshot.vehicleManufacturer} />
            <Row label={t("vehicleClass")} value={snapshot.vehicleClass} />
            <Row label={t("vehicleType")} value={snapshot.vehicleType} />
            <Row label={t("speed")} value={snapshot.speed != null ? `${Math.round(snapshot.speed)} m/s` : null} />
            <Row label={t("hydrogenFuel")} value={percent(snapshot.hydrogenFuel)} />
            <Row label={t("quantumFuel")} value={percent(snapshot.quantumFuel)} />
            <Row
              label={t("quantum")}
              value={[snapshot.quantum, snapshot.quantumDestination].filter(Boolean).join(" · ") || null}
            />
            <Row label={t("where")} value={snapshot.location} />
            <Row label={t("pilot")} value={snapshot.player} />
          </dl>
        ) : (
          <p className="mt-2 text-xs text-cyan-50/60">{t("noShip")}</p>
        )}
      </section>

      <section className="rounded-lg border border-cyan-200/15 p-3">
        <h3 className="text-sm font-medium">{t("damage")}</h3>
        <p className="mt-1 text-xs leading-5 text-cyan-50/55">{t("damageEventsUnavailable")}</p>
        {live ? (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <Row label={t("hull")} value={percent(snapshot.hull) ?? t("hullUnavailable")} />
            <Row label={t("shields")} value={percent(snapshot.shield)} />
            <Row
              label={t("shieldFaces")}
              value={
                snapshot.shieldFaces.length > 0
                  ? snapshot.shieldFaces.map((face) => percent(face)).filter(Boolean).join(" · ")
                  : null
              }
            />
            <Row label={t("hitWarning")} value={snapshot.hitWarning} />
          </dl>
        ) : null}
        {live && snapshot.damageNotes.length > 0 ? (
          <ul className="mt-2 space-y-1 text-xs text-cyan-50/75">
            {snapshot.damageNotes.map((note) => (
              <li key={`${note.at}-${note.text}`}>{note.text}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-cyan-50/60">{t("noDamageYet")}</p>
        )}
      </section>

      <section className="rounded-lg border border-cyan-200/15 p-3">
        <h3 className="text-sm font-medium">{t("cargo")}</h3>
        <p className="mt-2 text-xs leading-5 text-cyan-50/60">{t("cargoUnavailable")}</p>
      </section>

      <section className="rounded-lg border border-cyan-200/15 p-3">
        <h3 className="text-sm font-medium">{t("power")}</h3>
        <p className="mt-1 text-xs leading-5 text-cyan-50/55">{t("powerDistributionUnavailable")}</p>
        {live && snapshot.power ? (
          <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
            {snapshot.power.map((system) => (
              <li key={system.id} className="flex items-center justify-between gap-2 rounded-md border border-cyan-200/10 px-2 py-1">
                <span>{POWER_LABEL[system.id] ? t(POWER_LABEL[system.id]) : system.id}</span>
                <span className={system.on ? "text-cyan-50" : "text-cyan-50/45"}>{system.on ? t("powerOn") : t("powerOff")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-cyan-50/60">{t("powerUnavailable")}</p>
        )}
      </section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="contents">
      <dt className="text-cyan-50/55">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function percent(value: number | null): string | null {
  if (value == null) return null;
  return `${Math.round(value * 100)}%`;
}
