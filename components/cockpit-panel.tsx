"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cockpitAlerts, demoTelemetry } from "@/lib/cockpit-alerts";
import { loadCompanion } from "@/lib/companion-store";
import { COCKPIT_CONTROLS, normalizeGameKey } from "@/lib/game-keys";
import { lookupSignature } from "@/lib/mining";
import { loadState } from "@/lib/storage";
import { emptyTelemetry, type TelemetrySnapshot } from "@/lib/telemetry-types";

const TABS = ["Flight", "On foot", "Contracts", "Mining", "Blueprints", "Controls", "Alerts"] as const;
const BIND_KEY = "lodestar.cockpit.binds.v1";
const HUNT_KEY = "lodestar.cockpit.hunt.v1";

type Tab = (typeof TABS)[number];

export function CockpitRoute() {
  const lookOnly = useSearchParams().get("look") === "1";
  return <CockpitPanel lookOnly={lookOnly} />;
}

export function CockpitPanel({ lookOnly = false }: { lookOnly?: boolean }) {
  const [tab, setTab] = useState<Tab>("Flight");
  const [live, setLive] = useState<TelemetrySnapshot>(emptyTelemetry());
  const [signature, setSignature] = useState("3170");
  const [binds, setBinds] = useState<Record<string, string>>(() => readJson(BIND_KEY, {}));
  const [controlNote, setControlNote] = useState("");
  const [lookUrl, setLookUrl] = useState("");
  const [blueprintQuery, setBlueprintQuery] = useState("");
  const [blueprints, setBlueprints] = useState<{ uuid: string; name: string }[]>([]);
  const [hunt, setHunt] = useState<string[]>(() => readJson(HUNT_KEY, []));
  const [contracts] = useState(() =>
    typeof window === "undefined" ? [] : loadState().contracts.map((contract) => ({ title: contract.title, status: contract.status })),
  );
  const [refinery] = useState(() =>
    typeof window === "undefined"
      ? []
      : loadCompanion().refinery.map((order) => `${order.ore} · ${order.station} · ${order.collected ? "collected" : "timing"}`),
  );

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/telemetry");
        const payload = (await response.json()) as TelemetrySnapshot;
        if (!cancelled) setLive(payload);
      } catch {
        if (!cancelled) setLive(emptyTelemetry({ error: "Could not reach the telemetry reader." }));
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    void fetch("/api/look-url")
      .then((response) => response.json())
      .then((payload: { url?: string }) => setLookUrl(payload.url ?? ""))
      .catch(() => setLookUrl(""));
  }, []);

  useEffect(() => {
    if (!blueprintQuery.trim()) return;
    const timer = window.setTimeout(() => {
      void fetch(`/api/blueprints?q=${encodeURIComponent(blueprintQuery)}`)
        .then((response) => response.json())
        .then((payload: { blueprints?: { uuid: string; name: string }[] }) => setBlueprints(payload.blueprints ?? []))
        .catch(() => setBlueprints([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [blueprintQuery]);

  const remoteLook = typeof window !== "undefined" && window.location.hostname !== "127.0.0.1" && window.location.hostname !== "localhost";
  const viewing = lookOnly || remoteLook;
  const demo = !live.connected;
  const snapshot = demo ? demoTelemetry() : live;
  const alerts = cockpitAlerts(snapshot);
  const hits = useMemo(() => lookupSignature(Number(signature) || 0), [signature]);

  function saveBind(id: string, value: string) {
    const next = { ...binds, [id]: value.toUpperCase() };
    setBinds(next);
    window.localStorage.setItem(BIND_KEY, JSON.stringify(next));
  }

  async function press(id: string) {
    const key = normalizeGameKey(binds[id] ?? "");
    if (!key) {
      setControlNote("Set the key from your own Star Citizen binds first.");
      return;
    }
    if (viewing) {
      setControlNote("This phone view can look. It cannot press keys.");
      return;
    }
    try {
      if (window.lodestar?.pressKey) {
        const result = await window.lodestar.pressKey(key);
        if (!result.ok) throw new Error(result.error ?? "Could not press that key");
      } else {
        const response = await fetch("/api/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ control: id, key }),
        });
        const payload = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Could not press that key");
      }
      setControlNote(`Pressed ${key}.`);
    } catch (error) {
      setControlNote(error instanceof Error ? error.message : "Could not press that key");
    }
  }

  function toggleHunt(name: string) {
    const next = hunt.includes(name) ? hunt.filter((item) => item !== name) : [...hunt, name];
    setHunt(next);
    window.localStorage.setItem(HUNT_KEY, JSON.stringify(next));
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-medium">Cockpit</h2>
        <p className="mt-1 text-sm leading-6 text-cyan-50/70">
          Flight, on-foot vitals, contracts, mining, blueprints, and alerts from telemetry and your local lists. Controls press the key you type from your own binds. Lodestar does not rewrite the game&apos;s controls file.
        </p>
      </div>
      {demo ? (
        <p className="rounded-lg border border-amber-200/30 bg-amber-200/10 px-3 py-2 text-sm text-amber-100">
          Demo scene. Connect telemetry on the Ship tab to replace this with the live game.
        </p>
      ) : null}
      {viewing ? <p className="text-xs text-cyan-50/60">Look only. This view cannot press game keys or change the passphrase.</p> : null}
      {lookUrl && !viewing ? (
        <p className="text-xs text-cyan-50/60">
          Second screen or phone, look only: <span className="break-all text-cyan-50">{lookUrl}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1">
        {TABS.map((item) => (
          <Button key={item} size="sm" variant={tab === item ? "default" : "outline"} onClick={() => setTab(item)}>
            {item}
          </Button>
        ))}
      </div>

      {tab === "Flight" ? (
        <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
          <Stat label="Ship" value={snapshot.vehicle} />
          <Stat label="Speed" value={snapshot.speed != null ? `${Math.round(snapshot.speed)} m/s` : null} />
          <Stat label="Heading" value={snapshot.heading != null ? `${Math.round(snapshot.heading)}°` : null} />
          <Stat label="Altitude" value={snapshot.altitude != null ? `${Math.round(snapshot.altitude)} m` : null} />
          <Stat label="Radar altitude" value={snapshot.radarAltitude != null ? `${Math.round(snapshot.radarAltitude)} m` : null} />
          <Stat label="Hydrogen" value={percent(snapshot.hydrogenFuel)} />
          <Stat label="Quantum fuel" value={percent(snapshot.quantumFuel)} />
          <Stat label="Hull" value={percent(snapshot.hull)} />
          <Stat label="Shields" value={percent(snapshot.shield)} />
          <Stat label="Gear" value={snapshot.gear} />
          <Stat label="Master mode" value={snapshot.masterMode} />
          <Stat label="Boost" value={snapshot.boostReserves != null ? percent(snapshot.boostReserves) : null} />
          <Stat label="Quantum" value={[snapshot.quantum, snapshot.quantumDestination].filter(Boolean).join(" · ") || null} />
          <Stat label="ETA" value={snapshot.quantumEtaSeconds != null ? `${Math.round(snapshot.quantumEtaSeconds)} s` : null} />
          <Stat label="Flares" value={snapshot.flares != null ? String(snapshot.flares) : null} />
          <Stat label="Where" value={snapshot.location} />
        </dl>
      ) : null}

      {tab === "On foot" ? (
        <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
          <Stat label="Health" value={percent(snapshot.health)} />
          <Stat label="Oxygen" value={percent(snapshot.oxygen)} />
          <Stat label="Hunger" value={percent(snapshot.hunger)} />
          <Stat label="Thirst" value={percent(snapshot.thirst)} />
          <Stat label="Body" value={snapshot.bodyTemperature != null ? `${snapshot.bodyTemperature.toFixed(1)} °C` : null} />
          <Stat label="Outside" value={snapshot.externalTemperature != null ? `${Math.round(snapshot.externalTemperature)} °C` : null} />
          <Stat label="Heart rate" value={snapshot.heartRate != null ? `${Math.round(snapshot.heartRate)} bpm` : null} />
          <Stat label="Gravity" value={snapshot.gravity != null ? `${snapshot.gravity.toFixed(2)} G` : null} />
          <Stat label="Pressure" value={snapshot.pressure != null ? `${snapshot.pressure.toFixed(2)} atm` : null} />
          <Stat label="Breathable" value={snapshot.breathable == null ? null : snapshot.breathable ? "Yes" : "No"} />
          <Stat label="CrimeStat" value={snapshot.crimeStat != null ? String(snapshot.crimeStat) : null} />
          <Stat label="aUEC" value={snapshot.wallet != null ? snapshot.wallet.toLocaleString() : null} />
          <Stat label="Armistice" value={snapshot.armistice == null ? null : snapshot.armistice ? "Yes" : "No"} />
          <Stat label="Stance" value={snapshot.locomotion} />
        </dl>
      ) : null}

      {tab === "Contracts" ? (
        <div className="space-y-2 text-sm">
          <p>Tracked: {snapshot.trackedContract ?? "None"}</p>
          <p className="text-cyan-50/70">{snapshot.trackedObjective ?? "No live objective."}</p>
          <ul className="space-y-1">
            {contracts.length === 0 ? <li className="text-cyan-50/55">No accepted contracts saved on this computer.</li> : null}
            {contracts.map((contract, index) => (
              <li key={`${contract.title}-${index}`} className="break-words rounded-md border border-cyan-200/10 px-2 py-1">
                {contract.title} · {contract.status}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "Mining" ? (
        <div className="space-y-2">
          <Input value={signature} onChange={(event) => setSignature(event.target.value)} aria-label="Scanner signature" />
          <p className="text-sm">
            {hits.length > 0 ? hits.map((hit) => `${hit.ore} ×${hit.rocks}`).join(", ") : "No ore matches that signature."}
          </p>
          <ul className="space-y-1 text-sm">
            {refinery.length === 0 ? <li className="text-cyan-50/55">No refinery orders on this computer.</li> : null}
            {refinery.map((order) => (
              <li key={order}>{order}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "Blueprints" ? (
        <div className="space-y-2">
          <Input value={blueprintQuery} onChange={(event) => setBlueprintQuery(event.target.value)} placeholder="Blueprint name" />
          <ul className="space-y-1 text-sm">
            {(blueprintQuery.trim() ? blueprints : []).map((blueprint) => (
              <li key={blueprint.uuid} className="flex items-center justify-between gap-2">
                <span className="break-words">{blueprint.name}</span>
                <button type="button" className="text-xs underline" onClick={() => toggleHunt(blueprint.name)}>
                  {hunt.includes(blueprint.name) ? "Hunting" : "Hunt"}
                </button>
              </li>
            ))}
          </ul>
          {hunt.length > 0 ? <p className="text-xs text-cyan-50/60">Hunting: {hunt.join(", ")}</p> : null}
        </div>
      ) : null}

      {tab === "Controls" ? (
        <div className="space-y-2">
          <p className="text-xs text-cyan-50/60">Type the key already bound in Star Citizen. The button presses that key. It does not change the game files.</p>
          {COCKPIT_CONTROLS.map((control) => (
            <div key={control.id} className="flex items-center gap-2">
              <span className="w-28 text-sm">{control.label}</span>
              <Input
                value={binds[control.id] ?? ""}
                onChange={(event) => saveBind(control.id, event.target.value)}
                aria-label={`${control.label} key`}
                disabled={viewing}
                className="w-24"
              />
              <Button size="sm" disabled={viewing} onClick={() => void press(control.id)}>
                Press
              </Button>
            </div>
          ))}
          {controlNote ? <p className="text-xs text-amber-100">{controlNote}</p> : null}
        </div>
      ) : null}

      {tab === "Alerts" ? (
        <ul className="space-y-1 text-sm">
          {alerts.length === 0 ? <li className="text-cyan-50/55">No alert right now.</li> : null}
          {alerts.map((alert) => (
            <li key={alert.id} className="rounded-md border border-amber-200/30 px-2 py-1 text-amber-100">
              {alert.text}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(window.localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

function Stat({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-lg border border-cyan-200/15 px-2 py-2">
      <dt className="text-[11px] text-cyan-50/50">{label}</dt>
      <dd className="break-words">{value || "—"}</dd>
    </div>
  );
}

function percent(value: number | null): string | null {
  if (value == null) return null;
  return `${Math.round(value * 100)}%`;
}
