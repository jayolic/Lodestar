"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PanelLead } from "@/components/panel-lead";
import { ShipViewer } from "@/components/ship-viewer";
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

export function ShipPanel({
  telemetry,
  passphrase,
  passphraseSaved,
  replacingPassphrase,
  telemetryBusy,
  onPassphrase,
  onConnect,
  onDisconnect,
  onReplace,
  onClear,
  onOpenCockpit,
}: {
  telemetry: TelemetrySnapshot | null;
  passphrase: string;
  passphraseSaved: boolean;
  replacingPassphrase: boolean;
  telemetryBusy: boolean;
  onPassphrase: (value: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onReplace: () => void;
  onClear: () => void;
  onOpenCockpit: () => void;
}) {
  const { t } = useLocale();
  const live = telemetry?.connected === true;
  const ship = live ? telemetry.vehicle : null;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PanelLead title={t("shipTelemetry")} detail={t("shipHelpShort")} />
        <Button size="sm" variant="outline" onClick={onOpenCockpit}>
          {t("openCockpit")}
        </Button>
      </div>

      <div className="lodestar-tile flex flex-wrap items-end gap-2">
        <div className="min-w-[12rem] flex-1">
          <p className="text-[11px] tracking-[0.14em] text-cyan-200/70 uppercase">
            {live ? t("telemetryLive") : t("telemetryDisconnected")}
          </p>
          {passphraseSaved && !replacingPassphrase ? (
            <p className="mt-1 text-sm text-cyan-50/80">{t("passphraseSaved")}</p>
          ) : (
            <label className="mt-1 block text-xs text-cyan-50/70">
              {t("passphrase")}
              <Input
                type="password"
                value={passphrase}
                onChange={(event) => onPassphrase(event.target.value)}
                autoComplete="off"
                className="mt-1 border-cyan-200/20 bg-white/5"
              />
            </label>
          )}
        </div>
        <Button
          size="sm"
          disabled={telemetryBusy || ((!passphraseSaved || replacingPassphrase) && passphrase.length === 0)}
          onClick={onConnect}
        >
          {telemetryBusy ? t("connecting") : t("connect")}
        </Button>
        <Button size="sm" variant="outline" onClick={onDisconnect}>
          {t("disconnect")}
        </Button>
        {passphraseSaved ? (
          <Button size="sm" variant="outline" onClick={onReplace}>
            {t("replacePassphrase")}
          </Button>
        ) : null}
        {passphraseSaved ? (
          <Button size="sm" variant="outline" onClick={onClear}>
            {t("clearPassphrase")}
          </Button>
        ) : null}
      </div>

      {!passphraseSaved ? (
        <p className="rounded-lg border border-amber-200/30 bg-amber-200/10 px-3 py-2 text-sm text-amber-100">
          {t("passphraseRequired")}
        </p>
      ) : null}
      {!live && telemetry?.error ? <p className="text-sm text-amber-100">{telemetry.error}</p> : null}

      {ship ? (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]">
          <div className="min-h-[640px]">
            <ShipViewer
              key={ship}
              vehicle={ship}
              manufacturer={telemetry?.vehicleManufacturer}
              role={telemetry?.vehicleClass}
              className={telemetry?.vehicleClass}
              vehicleType={telemetry?.vehicleType}
            />
          </div>
          <ShipInstruments snapshot={telemetry} />
        </div>
      ) : (
        <div className="lodestar-tile">
          <p className="text-sm text-cyan-50">{live ? t("noShip") : t("shipNeedSeat")}</p>
          {live ? <ShipInstruments snapshot={telemetry} /> : null}
        </div>
      )}
    </section>
  );
}

function ShipInstruments({ snapshot }: { snapshot: TelemetrySnapshot | null }) {
  const { t } = useLocale();
  if (!snapshot?.connected) return null;
  return (
    <div className="space-y-3">
      <div>
        <p className="text-lg font-medium tracking-wide">{snapshot.vehicle ?? t("noShip")}</p>
        <p className="text-xs text-cyan-50/60">
          {[snapshot.vehicleManufacturer, snapshot.vehicleClass, snapshot.vehicleType, snapshot.location].filter(Boolean).join(" · ") || t("where")}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Gauge label={t("speed")} value={snapshot.speed != null ? `${Math.round(snapshot.speed)} m/s` : "—"} />
        <Gauge label={t("heading")} value={snapshot.heading != null ? `${Math.round(snapshot.heading)}°` : "—"} />
        <Gauge label={t("hull")} value={percent(snapshot.hull) ?? "—"} meter={snapshot.hull} />
        <Gauge label={t("shields")} value={percent(snapshot.shield) ?? "—"} meter={snapshot.shield} />
        <Gauge label={t("hydrogenFuel")} value={percent(snapshot.hydrogenFuel) ?? "—"} meter={snapshot.hydrogenFuel} />
        <Gauge label={t("quantumFuel")} value={percent(snapshot.quantumFuel) ?? "—"} meter={snapshot.quantumFuel} />
      </div>
      {snapshot.shieldFaces.length > 0 ? (
        <p className="text-xs text-cyan-50/70">
          {t("shieldFaces")}: {snapshot.shieldFaces.map((face) => percent(face)).filter(Boolean).join(" · ")}
        </p>
      ) : null}
      <p className="text-xs text-cyan-50/70">
        {[snapshot.quantum, snapshot.quantumDestination, snapshot.masterMode, snapshot.gear, snapshot.landed == null ? null : snapshot.landed ? t("landed") : t("inFlight")]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {snapshot.power ? (
        <ul className="grid grid-cols-2 gap-1 text-xs">
          {snapshot.power.map((system) => (
            <li key={system.id} className="flex items-center justify-between gap-2 rounded-sm border border-cyan-200/10 px-2 py-1">
              <span>{POWER_LABEL[system.id] ? t(POWER_LABEL[system.id]) : system.id}</span>
              <span className={system.on ? "text-cyan-50" : "text-cyan-50/45"}>{system.on ? t("powerOn") : t("powerOff")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {snapshot.damageNotes.length > 0 ? (
        <ul className="space-y-1 text-xs text-cyan-50/75">
          {snapshot.damageNotes.map((note) => (
            <li key={`${note.at}-${note.text}`}>{note.text}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Gauge({ label, value, meter }: { label: string; value: string; meter?: number | null }) {
  return (
    <div className="lodestar-tile">
      <p className="text-[10px] tracking-[0.16em] text-cyan-200/65 uppercase">{label}</p>
      <p className="mt-1 text-xl font-medium">{value}</p>
      {meter != null ? (
        <div className="lodestar-meter mt-2">
          <span style={{ width: `${Math.max(0, Math.min(100, Math.round(meter * 100)))}%` }} />
        </div>
      ) : null}
    </div>
  );
}

function percent(value: number | null): string | null {
  if (value == null) return null;
  return `${Math.round(value * 100)}%`;
}
