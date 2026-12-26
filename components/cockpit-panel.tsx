"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ShipViewer } from "@/components/ship-viewer";
import { cockpitAlerts, demoTelemetry } from "@/lib/cockpit-alerts";
import {
  defaultCockpitLayout,
  parseCockpitLayout,
  toggleHidden,
  LAYOUT_KEY,
  type CockpitLayout,
  type FlightPanelId,
  type FootPanelId,
} from "@/lib/cockpit-layout";
import { loadCompanion } from "@/lib/companion-store";
import { COCKPIT_CONTROLS, normalizeGameKey } from "@/lib/game-keys";
import { getOre, listOres, lookupSignature, signatureTable } from "@/lib/mining";
import { loadState } from "@/lib/storage";
import { emptyTelemetry, type TelemetrySnapshot } from "@/lib/telemetry-types";

const TABS = ["On foot", "Flight", "Ground", "Contracts", "Mining", "Blueprints", "Controls", "Alerts"] as const;
const BIND_KEY = "lodestar.cockpit.binds.v1";
const HUNT_KEY = "lodestar.cockpit.hunt.v1";

type Tab = (typeof TABS)[number];

export function CockpitRoute() {
  const lookOnly = useSearchParams().get("look") === "1";
  return <CockpitPanel lookOnly={lookOnly} />;
}

export function CockpitPanel({
  lookOnly = false,
  embedded = false,
  onLeaveDeck,
  onOpenMode,
}: {
  lookOnly?: boolean;
  embedded?: boolean;
  onLeaveDeck?: () => void;
  onOpenMode?: (mode: "map" | "contracts") => void;
}) {
  const [tab, setTab] = useState<Tab>("Flight");
  const [autoFollow, setAutoFollow] = useState(true);
  const [live, setLive] = useState<TelemetrySnapshot>(emptyTelemetry());
  const [signature, setSignature] = useState("");
  const [oreQuery, setOreQuery] = useState("");
  const [openOre, setOpenOre] = useState<string | null>(null);
  const [binds, setBinds] = useState<Record<string, string>>(() => readJson(BIND_KEY, {}));
  const [layout, setLayout] = useState<CockpitLayout>(() => parseCockpitLayout(readJson(LAYOUT_KEY, defaultCockpitLayout())));
  const [editing, setEditing] = useState(false);
  const [controlNote, setControlNote] = useState("");
  const [lookUrl, setLookUrl] = useState("");
  const [blueprintQuery, setBlueprintQuery] = useState("");
  const [blueprints, setBlueprints] = useState<{ uuid: string; name: string }[]>([]);
  const [hunt, setHunt] = useState<string[]>(() => readJson(HUNT_KEY, []));
  const [now, setNow] = useState<Date | null>(null);
  const [contracts] = useState(() =>
    typeof window === "undefined"
      ? []
      : loadState()
          .contracts.filter((contract) => contract.status === "active")
          .map((contract) => ({ title: contract.title, status: contract.status })),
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
    const tick = () => setNow(new Date());
    const start = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    function reloadLock() {
      setLayout(parseCockpitLayout(readJson(LAYOUT_KEY, defaultCockpitLayout())));
    }
    window.addEventListener("lodestar-lock", reloadLock);
    return () => window.removeEventListener("lodestar-lock", reloadLock);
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
  const [demoShip, setDemoShip] = useState<"cutlass" | "aurora">("cutlass");
  const snapshot = demo
    ? {
        ...demoTelemetry(),
        vehicle: demoShip === "aurora" ? "RSI Aurora Mk II" : "Drake Cutlass Black",
        vehicleClass: demoShip === "aurora" ? "Aurora Mk II" : "Cutlass Black",
        vehicleManufacturer: demoShip === "aurora" ? "Roberts Space Industries" : "Drake Interplanetary",
      }
    : live;
  const alerts = cockpitAlerts(snapshot);
  const hits = useMemo(() => lookupSignature(Number(signature) || 0), [signature]);
  const ores = useMemo(() => listOres(oreQuery), [oreQuery]);
  const table = useMemo(() => signatureTable(), []);

  const followedTab: Tab | null = !autoFollow
    ? null
    : snapshot.vehicleType && /ground|grav/i.test(snapshot.vehicleType)
      ? "Ground"
      : snapshot.vehicle
        ? "Flight"
        : snapshot.locomotion && snapshot.locomotion !== "seated"
          ? "On foot"
          : null;
  const activeTab = followedTab ?? tab;

  function saveLayout(next: CockpitLayout) {
    setLayout(next);
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(next));
  }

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

  function appendDigit(digit: string) {
    setSignature((current) => `${current}${digit}`.replace(/^0+(?=\d)/, "").slice(0, 8));
  }

  const powerOn = snapshot.power?.some((system) => system.id === "powerplants" && system.on) ?? null;
  const weaponsOn = snapshot.power?.find((system) => system.id === "weapons")?.on ?? null;
  const enginesOn = snapshot.power?.find((system) => system.id === "engines")?.on ?? null;

  return (
    <section className="cockpit-hud flex min-h-full flex-col gap-2 text-[#d7eef6]">
      <header className="flex flex-wrap items-center gap-2 border-b border-cyan-300/15 pb-2">
        {embedded ? null : (
          <div className="mr-auto">
            <p className="font-heading text-sm tracking-[0.22em] text-cyan-100 uppercase">Lodestar</p>
            <p className="text-[11px] text-cyan-50/50">Independent cockpit. No live value is invented.</p>
          </div>
        )}
        {onLeaveDeck ? (
          <button type="button" className="cockpit-tab" onClick={onLeaveDeck}>
            Deck
          </button>
        ) : null}
        <div className="flex flex-wrap gap-1">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              className={`cockpit-tab ${activeTab === item ? "cockpit-tab-on" : ""}`}
              onClick={() => {
                setAutoFollow(false);
                setTab(item);
              }}
            >
              {item}
            </button>
          ))}
          {onOpenMode ? (
            <button type="button" className="cockpit-tab" onClick={() => onOpenMode("map")}>
              Map
            </button>
          ) : null}
          <button type="button" className={`cockpit-tab ${autoFollow ? "cockpit-tab-on" : ""}`} onClick={() => setAutoFollow((value) => !value)}>
            Auto
          </button>
          <button
            type="button"
            className={`cockpit-tab ${editing ? "cockpit-tab-on" : ""}`}
            onClick={() => {
              if (layout.locked) return;
              setEditing((value) => !value);
            }}
            title={layout.locked ? "Unlock the layout before you hide a panel." : "Hide or restore cockpit panels."}
          >
            {editing ? "Done" : "Edit panels"}
          </button>
          <button
            type="button"
            className={`cockpit-tab ${layout.locked ? "cockpit-tab-on" : ""}`}
            onClick={() => saveLayout({ ...layout, locked: !layout.locked })}
            title="Hide the panels you don't want on this tab."
          >
            {layout.locked ? "Unlock" : "Lock"}
          </button>
        </div>
      </header>

      {demo ? (
        <p className="rounded-sm border border-amber-200/30 bg-amber-200/10 px-3 py-2 text-xs text-amber-100">
          Demo scene. Connect telemetry on the Ship tab to replace this with the live game.
        </p>
      ) : null}
      {viewing ? <p className="text-xs text-cyan-50/60">Look only. This view cannot press game keys or change the passphrase.</p> : null}
      {lookUrl && !viewing ? (
        <p className="text-xs text-cyan-50/60">
          Second screen or phone, look only: <span className="break-all text-cyan-50">{lookUrl}</span>
        </p>
      ) : null}
      {editing ? (
        <div className="flex flex-wrap gap-1 text-[11px]">
          {layout.hiddenFlight.map((id) => (
            <button key={`flight-${id}`} type="button" className="cockpit-tab" onClick={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, id) })}>
              Show {id}
            </button>
          ))}
          {layout.hiddenFoot.map((id) => (
            <button key={`foot-${id}`} type="button" className="cockpit-tab" onClick={() => saveLayout({ ...layout, hiddenFoot: toggleHidden(layout.hiddenFoot, id) })}>
              Show {id}
            </button>
          ))}
        </div>
      ) : null}

      {activeTab === "On foot" ? (
        <div className="grid gap-2 lg:grid-cols-[18rem_minmax(0,1fr)]">
          {hiddenFoot(layout, "identity") ? null : (
            <HudPanel title="Personal systems" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFoot: toggleHidden(layout.hiddenFoot, "identity") })}>
              <p className="text-sm">{snapshot.player ?? "No player reported"}</p>
              <p className="mt-1 text-xs text-cyan-50/60">{snapshot.location ?? "No location reported"}</p>
              <div className="mt-3 grid min-h-[22rem] grid-cols-[7.5rem_minmax(0,1fr)] gap-2">
                <div className="space-y-1 text-[10px] leading-3 text-cyan-50/70">
                  <GearSlot label="Undersuit" />
                  <GearSlot label="Helmet" />
                  <GearSlot label="Core" />
                  <GearSlot label="Arms" />
                  <GearSlot label="Legs" />
                  <GearSlot label="Backpack" />
                </div>
                <SuitFigure />
                <div className="col-span-2 space-y-1 text-[10px] leading-3 text-cyan-50/70">
                  <GearSlot label="Primary weapon" />
                  <GearSlot label="Secondary weapon" />
                  <GearSlot label="Utility" />
                </div>
              </div>
              <dl className="mt-3 space-y-1 text-xs">
                <Row label="Stance" value={snapshot.locomotion} />
                <Row label="CrimeStat" value={snapshot.crimeStat != null ? String(snapshot.crimeStat) : null} />
                <Row label="aUEC" value={snapshot.wallet != null ? snapshot.wallet.toLocaleString() : null} />
                <Row label="Armistice" value={yesNo(snapshot.armistice)} />
              </dl>
              <div className="mt-4 flex items-end gap-3">
                <GaugeRing value={snapshot.health} label="Health" />
                <div>
                  <p className="text-[11px] text-cyan-50/50">Heart rate</p>
                  <p className="text-2xl font-medium">{snapshot.heartRate != null ? `${Math.round(snapshot.heartRate)} bpm` : "—"}</p>
                </div>
              </div>
            </HudPanel>
          )}
          <div className="grid gap-2">
            {hiddenFoot(layout, "vitals") ? null : (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                <VitalCard title="Oxygen" value={percent(snapshot.oxygen)} bar={snapshot.oxygen} editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFoot: toggleHidden(layout.hiddenFoot, "vitals") })} />
                <VitalCard title="Body temp" value={snapshot.bodyTemperature != null ? `${snapshot.bodyTemperature.toFixed(1)} °C` : null} />
                <VitalCard title="Hydration" value={percent(snapshot.thirst)} bar={snapshot.thirst} />
                <VitalCard title="Nutrition" value={percent(snapshot.hunger)} bar={snapshot.hunger} />
                <VitalCard title="Atmosphere" value={snapshot.breathable == null ? null : snapshot.breathable ? "Breathable" : "Not breathable"} />
              </div>
            )}
            {hiddenFoot(layout, "environment") ? null : (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                <VitalCard title="Outside" value={snapshot.externalTemperature != null ? `${Math.round(snapshot.externalTemperature)} °C` : null} editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFoot: toggleHidden(layout.hiddenFoot, "environment") })} />
                <VitalCard title="Pressure" value={snapshot.pressure != null ? `${snapshot.pressure.toFixed(2)} atm` : null} />
                <VitalCard title="Gravity" value={snapshot.gravity != null ? `${snapshot.gravity.toFixed(2)} G` : null} />
                <VitalCard title="Radiation" value={snapshot.radiation != null ? snapshot.radiation.toFixed(2) : null} />
                <VitalCard title="Zone" value={snapshot.armistice == null ? null : snapshot.armistice ? "Armistice" : "Open"} />
              </div>
            )}
            <div className="grid gap-2 md:grid-cols-3">
              {hiddenFoot(layout, "status") ? null : (
                <HudPanel title="Status" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFoot: toggleHidden(layout.hiddenFoot, "status") })}>
                  <p className="text-sm">{alerts.length === 0 ? "Nothing in your system that Lodestar can name." : `${alerts.length} alert${alerts.length === 1 ? "" : "s"}`}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-1 text-xs">
                    <Row label="Health" value={percent(snapshot.health)} />
                    <Row label="Stance" value={snapshot.locomotion} />
                    <Row label="CrimeStat" value={snapshot.crimeStat != null ? String(snapshot.crimeStat) : null} />
                    <Row label="Armistice" value={yesNo(snapshot.armistice)} />
                    <Row label="aUEC" value={snapshot.wallet != null ? snapshot.wallet.toLocaleString() : null} />
                    <Row label="Intoxication" value={snapshot.intoxication != null ? String(snapshot.intoxication) : null} />
                  </dl>
                </HudPanel>
              )}
              {hiddenFoot(layout, "events") ? null : (
                <HudPanel title="Event log" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFoot: toggleHidden(layout.hiddenFoot, "events") })}>
                  <ul className="space-y-1 text-xs">
                    {snapshot.damageNotes.length === 0 ? <li className="text-cyan-50/55">No telemetry event reported.</li> : null}
                    {snapshot.damageNotes.map((note) => (
                      <li key={`${note.at}-${note.text}`}>{note.text}</li>
                    ))}
                    {alerts.map((alert) => (
                      <li key={alert.id} className="text-amber-100">
                        {alert.text}
                      </li>
                    ))}
                  </ul>
                </HudPanel>
              )}
              <HudPanel title="Party">
                <p className="text-sm text-cyan-50/70">Party is not reported by telemetry.</p>
              </HudPanel>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === "Flight" || activeTab === "Ground" ? (
        <div className="grid gap-2 xl:grid-cols-[minmax(32rem,46%)_minmax(0,1fr)_15rem]">
          {hiddenFlight(layout, "vehicle") ? null : (
            <HudPanel
              title="Active vehicle"
              editing={editing && !layout.locked}
              onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "vehicle") })}
            >
              <ShipViewer
                key={snapshot.vehicle ?? "none"}
                vehicle={snapshot.vehicle}
                manufacturer={snapshot.vehicleManufacturer}
                role={snapshot.vehicleClass}
                className={snapshot.vehicleClass}
                vehicleType={activeTab === "Ground" ? snapshot.vehicleType ?? "ground" : snapshot.vehicleType}
              />
              {demo ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  <button type="button" className={`cockpit-tab ${demoShip === "cutlass" ? "cockpit-tab-on" : ""}`} onClick={() => setDemoShip("cutlass")}>
                    Cutlass Black
                  </button>
                  <button type="button" className={`cockpit-tab ${demoShip === "aurora" ? "cockpit-tab-on" : ""}`} onClick={() => setDemoShip("aurora")}>
                    Aurora Mk II
                  </button>
                </div>
              ) : null}
              <p className="mt-2 text-lg font-medium tracking-wide">{snapshot.vehicle ?? "No ship reported"}</p>
              <p className="text-xs text-cyan-50/60">{[snapshot.vehicleManufacturer, snapshot.vehicleClass, snapshot.vehicleType].filter(Boolean).join(" · ") || "No manufacturer reported"}</p>
              <p className="mt-2 text-xs text-cyan-200">{snapshot.landed == null ? "Landed state not reported" : snapshot.landed ? "Landed" : "In flight"}</p>
              <div className="mt-3 grid grid-cols-3 gap-1 text-center text-[11px]">
                <MiniStat label="Gear" value={snapshot.gear} />
                <MiniStat label="Mode" value={snapshot.masterMode} />
                <MiniStat label="Hull" value={percent(snapshot.hull)} />
              </div>
              <Bar label="Hull" value={snapshot.hull} />
              <Bar label="Shields" value={snapshot.shield} />
              <Bar label="Hydrogen" value={snapshot.hydrogenFuel} />
              <Bar label="Quantum" value={snapshot.quantumFuel} />
              <p className="mt-2 text-[11px] text-cyan-50/50">Official RSI hologram. Drag the ship to rotate it. Lodestar does not download the mesh.</p>
            </HudPanel>
          )}
          <div className="grid gap-2">
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
              {hiddenFlight(layout, "velocity") ? null : (
                <HudPanel title="Velocity" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "velocity") })}>
                  <p className="text-4xl font-medium">{snapshot.speed != null ? Math.round(snapshot.speed) : "—"}</p>
                  <p className="text-xs text-cyan-50/50">{(snapshot.masterMode ?? "scm").toUpperCase()} · Boost {percent(snapshot.boostReserves) ?? "not reported"}</p>
                  <Bar label="Boost" value={snapshot.boostReserves} />
                </HudPanel>
              )}
              {hiddenFlight(layout, "altitude") ? null : (
                <HudPanel title="Altitude" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "altitude") })}>
                  <p className="text-3xl font-medium">{snapshot.altitude != null ? `${Math.round(snapshot.altitude)} m` : "—"}</p>
                  <p className="mt-2 text-xs text-cyan-50/55">Radar {snapshot.radarAltitude != null ? `${Math.round(snapshot.radarAltitude)} m` : "not reported"}</p>
                </HudPanel>
              )}
              {hiddenFlight(layout, "heading") ? null : (
                <HudPanel title="Heading" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "heading") })}>
                  <p className="text-3xl font-medium">{snapshot.heading != null ? `${Math.round(snapshot.heading).toString().padStart(3, "0")}°` : "—"}</p>
                </HudPanel>
              )}
              {hiddenFlight(layout, "quantum") ? null : (
                <HudPanel title="Quantum" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "quantum") })}>
                  <p className="text-2xl font-medium uppercase">{snapshot.quantum ?? "Not reported"}</p>
                  <p className="mt-2 text-xs text-cyan-50/55">{snapshot.quantumDestination ?? "ETA not reported"}</p>
                  <p className="text-xs text-cyan-50/55">Fuel {percent(snapshot.quantumFuel) ?? "not reported"}</p>
                </HudPanel>
              )}
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {hiddenFlight(layout, "vspeed") ? null : (
                <HudPanel title="Vertical speed" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "vspeed") })}>
                  <p className="text-2xl font-medium">{snapshot.verticalSpeed != null ? `${snapshot.verticalSpeed.toFixed(1)} m/s` : "—"}</p>
                </HudPanel>
              )}
              {hiddenFlight(layout, "gload") ? null : (
                <HudPanel title="G-load" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "gload") })}>
                  <p className="text-2xl font-medium">—</p>
                  <p className="text-xs text-cyan-50/50">Not in telemetry</p>
                </HudPanel>
              )}
              {hiddenFlight(layout, "controls") ? null : (
                <HudPanel title="Controls · presses your own binds" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "controls") })}>
                  <div className="grid grid-cols-2 gap-1">
                    {COCKPIT_CONTROLS.slice(0, 4).map((control) => (
                      <ControlChip
                        key={control.id}
                        label={control.label}
                        bind={binds[control.id] ?? ""}
                        disabled={viewing}
                        onBind={(value) => saveBind(control.id, value)}
                        onPress={() => void press(control.id)}
                      />
                    ))}
                  </div>
                </HudPanel>
              )}
            </div>
            {hiddenFlight(layout, "hydrogen") ? null : (
              <HudPanel title="Hydrogen" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "hydrogen") })}>
                <p className="text-2xl font-medium">{percent(snapshot.hydrogenFuel) ?? "—"}</p>
              </HudPanel>
            )}
            {hiddenFlight(layout, "power") ? null : (
              <HudPanel title="Power management · on/off from telemetry · levels are not reported" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "power") })}>
                <div className="mt-1 grid gap-2 md:grid-cols-4">
                  <PowerCard
                    title="Power plant"
                    on={powerOn}
                    bind={binds.power ?? ""}
                    disabled={viewing}
                    onBind={(value) => saveBind("power", value)}
                    onPress={() => void press("power")}
                  />
                  <PowerCard title="Weapons" on={weaponsOn} bind={binds.weapons ?? ""} disabled={viewing} onBind={(value) => saveBind("weapons", value)} onPress={() => void press("weapons")} />
                  <PowerCard title="Thrusters" on={enginesOn} bind={binds.engines ?? ""} disabled={viewing} onBind={(value) => saveBind("engines", value)} onPress={() => void press("engines")} />
                  <PowerCard
                    title="Shields"
                    on={snapshot.power?.find((system) => system.id === "shieldGenerators")?.on ?? null}
                    bind={binds.shields ?? ""}
                    disabled={viewing}
                    onBind={(value) => saveBind("shields", value)}
                    onPress={() => void press("shields")}
                  />
                </div>
              </HudPanel>
            )}
            {hiddenFlight(layout, "status") ? null : (
              <HudPanel title="Where" editing={editing && !layout.locked} onHide={() => saveLayout({ ...layout, hiddenFlight: toggleHidden(layout.hiddenFlight, "status") })}>
                <p className="text-sm">{snapshot.location ?? "No location reported"}</p>
                <p className="mt-1 text-xs text-cyan-50/55">Flares {snapshot.flares ?? "—"} · Noise {snapshot.noise ?? "—"} · Lights {snapshot.lights == null ? "—" : snapshot.lights ? "On" : "Off"}</p>
              </HudPanel>
            )}
          </div>
          <aside className="grid gap-2">
            <HudPanel title="Contracts">
              <p className="text-sm">Tracked</p>
              <p className="mt-1 text-cyan-50">{snapshot.trackedContract ?? "None"}</p>
              <p className="mt-1 text-xs text-cyan-50/60">{snapshot.trackedObjective ?? "No live objective."}</p>
              <p className="mt-3 text-sm">Party</p>
              <p className="mt-1 text-xs text-cyan-50/60">Party is not reported by telemetry.</p>
            </HudPanel>
            <HudPanel title="Pilot">
              <p className="text-sm">{snapshot.player ?? "No player reported"}</p>
              <p className="mt-1 text-xs text-cyan-50/60">Health {percent(snapshot.health) ?? "not reported"} · Thirst {percent(snapshot.thirst) ?? "not reported"}</p>
            </HudPanel>
          </aside>
        </div>
      ) : null}

      {activeTab === "Contracts" ? (
        <HudPanel title="Contracts">
          <p className="text-sm">Tracked: {snapshot.trackedContract ?? "None"}</p>
          <p className="text-xs text-cyan-50/70">{snapshot.trackedObjective ?? "No live objective."}</p>
          <ul className="mt-2 space-y-1 text-sm">
            {contracts.length === 0 ? <li className="text-cyan-50/55">No accepted contracts saved on this computer.</li> : null}
            {contracts.map((contract, index) => (
              <li key={`${contract.title}-${index}`} className="rounded-sm border border-cyan-300/10 px-2 py-1">
                {contract.title}
              </li>
            ))}
          </ul>
        </HudPanel>
      ) : null}

      {activeTab === "Mining" ? (
        <div className="grid gap-2 lg:grid-cols-[16rem_minmax(0,1fr)_18rem]">
          <HudPanel title="RS scan">
            <p className="text-[11px] text-cyan-50/50">Auto-read off. Type the number from your own scan.</p>
            <p className="mt-2 text-right font-mono text-4xl">{signature || "0"} <span className="text-base text-cyan-50/50">RS</span></p>
            <div className="mt-2 grid grid-cols-3 gap-1">
              {["7", "8", "9", "4", "5", "6", "1", "2", "3"].map((digit) => (
                <button key={digit} type="button" className="cockpit-key" onClick={() => appendDigit(digit)}>
                  {digit}
                </button>
              ))}
              <button type="button" className="cockpit-key" onClick={() => setSignature("")}>
                Clear
              </button>
              <button type="button" className="cockpit-key" onClick={() => appendDigit("0")}>
                0
              </button>
              <button type="button" className="cockpit-key" onClick={() => setSignature((current) => current.slice(0, -1))}>
                ⌫
              </button>
            </div>
          </HudPanel>
          <HudPanel title="What it is">
            {signature && hits.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {hits.map((hit) => (
                  <li key={`${hit.ore}-${hit.rocks}-${hit.kind}`}>
                    {hit.ore} ×{hit.rocks} · {hit.kind}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-cyan-50/60">{signature ? "No ore matches that signature." : "Scan a rock, then type its RS number."}</p>
            )}
            <ul className="mt-3 space-y-1 text-xs text-cyan-50/70">
              {refinery.length === 0 ? <li>No refinery orders on this computer.</li> : null}
              {refinery.map((order) => (
                <li key={order}>{order}</li>
              ))}
            </ul>
          </HudPanel>
          <HudPanel title="Signatures">
            <input
              value={oreQuery}
              onChange={(event) => setOreQuery(event.target.value)}
              placeholder="Search an ore"
              className="mb-2 w-full rounded-sm border border-cyan-300/20 bg-black/30 px-2 py-1 text-xs"
            />
            <ul className="max-h-[28rem] space-y-1 overflow-auto text-xs">
              {(oreQuery.trim() ? ores.map((ore) => table.find((row) => row.ore === ore.name)).filter(Boolean) : table).map((row) =>
                row ? (
                  <li key={row.ore}>
                    <button type="button" className="flex w-full items-center justify-between gap-2 rounded-sm border border-cyan-300/10 px-2 py-1 text-left" onClick={() => setOpenOre(openOre === row.ore ? null : row.ore)}>
                      <span>{row.ore}</span>
                      <span className="font-mono text-cyan-100">{row.signature}</span>
                    </button>
                    {openOre === row.ore ? (
                      <p className="px-2 py-1 text-cyan-50/60">
                        Clusters: {row.clusters.join(" · ")}
                        {getOre(row.ore)?.locations[0] ? ` · ${getOre(row.ore)?.locations[0]?.name}` : ""}
                      </p>
                    ) : null}
                  </li>
                ) : null,
              )}
            </ul>
          </HudPanel>
        </div>
      ) : null}

      {activeTab === "Blueprints" ? (
        <HudPanel title="Blueprints">
          <input
            value={blueprintQuery}
            onChange={(event) => setBlueprintQuery(event.target.value)}
            placeholder="Blueprint name"
            className="w-full rounded-sm border border-cyan-300/20 bg-black/30 px-2 py-1 text-sm"
          />
          <ul className="mt-2 space-y-1 text-sm">
            {(blueprintQuery.trim() ? blueprints : []).map((blueprint) => (
              <li key={blueprint.uuid} className="flex items-center justify-between gap-2">
                <span>{blueprint.name}</span>
                <button type="button" className="text-xs underline" onClick={() => toggleHunt(blueprint.name)}>
                  {hunt.includes(blueprint.name) ? "Hunting" : "Hunt"}
                </button>
              </li>
            ))}
          </ul>
          {hunt.length > 0 ? <p className="mt-2 text-xs text-cyan-50/60">Hunting: {hunt.join(", ")}</p> : null}
        </HudPanel>
      ) : null}

      {activeTab === "Controls" ? (
        <HudPanel title="Controls">
          <p className="text-xs text-cyan-50/60">Type the key already bound in Star Citizen. The button presses that key. It does not change the game files.</p>
          <div className="mt-2 space-y-2">
            {COCKPIT_CONTROLS.map((control) => (
              <div key={control.id} className="flex items-center gap-2">
                <span className="w-28 text-sm">{control.label}</span>
                <input
                  value={binds[control.id] ?? ""}
                  onChange={(event) => saveBind(control.id, event.target.value)}
                  aria-label={`${control.label} key`}
                  disabled={viewing}
                  className="w-24 rounded-sm border border-cyan-300/20 bg-black/30 px-2 py-1 text-sm"
                />
                <button type="button" className="cockpit-tab" disabled={viewing} onClick={() => void press(control.id)}>
                  Press
                </button>
              </div>
            ))}
          </div>
          {controlNote ? <p className="mt-2 text-xs text-amber-100">{controlNote}</p> : null}
        </HudPanel>
      ) : null}

      {activeTab === "Alerts" ? (
        <HudPanel title="Alerts">
          <ul className="space-y-1 text-sm">
            {alerts.length === 0 ? <li className="text-cyan-50/55">No alert right now.</li> : null}
            {alerts.map((alert) => (
              <li key={alert.id} className="rounded-sm border border-amber-200/30 px-2 py-1 text-amber-100">
                {alert.text}
              </li>
            ))}
          </ul>
        </HudPanel>
      ) : null}

      {controlNote && activeTab !== "Controls" ? <p className="text-xs text-amber-100">{controlNote}</p> : null}

      <footer className="mt-auto flex flex-wrap items-center gap-3 border-t border-cyan-300/15 bg-[#020508] pt-2 text-[11px] text-cyan-50/60">
        <span className={alerts.length === 0 ? "text-emerald-300" : "text-amber-200"}>{alerts.length === 0 ? "All systems nominal" : `${alerts.length} alert${alerts.length === 1 ? "" : "s"}`}</span>
        <span>Pwr {powerOn == null ? "—" : powerOn ? "on" : "off"}</span>
        <span>Wpn {weaponsOn == null ? "—" : weaponsOn ? "on" : "off"}</span>
        <span>Thr {enginesOn == null ? "—" : enginesOn ? "on" : "off"}</span>
        <span>{snapshot.locomotion ?? "No stance"}</span>
        <span>{snapshot.location ?? "No location"}</span>
        <span className="ml-auto">{now ? now.toLocaleTimeString() : ""}</span>
      </footer>
    </section>
  );
}

function hiddenFlight(layout: CockpitLayout, id: FlightPanelId) {
  return layout.hiddenFlight.includes(id);
}

function hiddenFoot(layout: CockpitLayout, id: FootPanelId) {
  return layout.hiddenFoot.includes(id);
}

function HudPanel({
  title,
  children,
  editing = false,
  onHide,
}: {
  title: string;
  children: ReactNode;
  editing?: boolean;
  onHide?: () => void;
}) {
  return (
    <section className={`cockpit-panel ${editing ? "cockpit-panel-edit" : ""}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-heading text-[11px] tracking-[0.18em] text-cyan-200/80 uppercase">{title}</h3>
        {editing && onHide ? (
          <button type="button" className="text-[10px] tracking-wide text-amber-200 uppercase" onClick={onHide}>
            Hide
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function VitalCard({
  title,
  value,
  bar,
  editing,
  onHide,
}: {
  title: string;
  value: string | null;
  bar?: number | null;
  editing?: boolean;
  onHide?: () => void;
}) {
  return (
    <HudPanel title={title} editing={editing} onHide={onHide}>
      <p className="text-3xl font-medium">{value ?? "—"}</p>
      {bar != null ? <Bar label={title} value={bar} /> : null}
    </HudPanel>
  );
}

function GearSlot({ label }: { label: string }) {
  return (
    <div className="rounded-sm border border-cyan-300/15 bg-black/20 px-1.5 py-1">
      <p className="tracking-wide text-cyan-200/70 uppercase">{label}</p>
      <p>Not reported</p>
    </div>
  );
}

function SuitFigure() {
  return (
    <svg viewBox="0 0 120 220" className="mx-auto h-full max-h-[22rem] w-full text-cyan-200/80" aria-hidden="true">
      <ellipse cx="60" cy="208" rx="34" ry="6" fill="none" stroke="currentColor" strokeOpacity="0.35" />
      <circle cx="60" cy="28" r="14" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M42 48h36l8 28-10 8v52l10 54H74l-8-46h-12l-8 46H34l10-54V84l-10-8z" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M34 78h-12v36h10M86 78h12v36H88" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M48 22h24" stroke="currentColor" strokeOpacity="0.5" />
    </svg>
  );
}

function GaugeRing({ value, label }: { value: number | null; label: string }) {
  const pct = value == null ? 0 : Math.round(value * 100);
  return (
    <div className="grid size-16 place-items-center rounded-full border-2 border-cyan-300/40 text-sm">
      <span>
        {value == null ? "—" : pct}
        <span className="block text-[9px] text-cyan-50/50">{label}</span>
      </span>
    </div>
  );
}

function Bar({ label, value }: { label: string; value: number | null }) {
  const width = value == null ? 0 : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="mt-2">
      <div className="mb-1 flex justify-between text-[10px] text-cyan-50/45">
        <span>{label}</span>
        <span>{value == null ? "—" : `${width}%`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-cyan-950">
        <div className="h-full bg-cyan-300" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="rounded-sm border border-cyan-300/10 px-1 py-1">
      <p className="text-cyan-50/45">{label}</p>
      <p>{value || "—"}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-cyan-50/50">{label}</dt>
      <dd>{value || "—"}</dd>
    </div>
  );
}

function ControlChip({
  label,
  bind,
  disabled,
  onBind,
  onPress,
}: {
  label: string;
  bind: string;
  disabled: boolean;
  onBind: (value: string) => void;
  onPress: () => void;
}) {
  return (
    <div className="rounded-sm border border-cyan-300/15 p-1">
      <button type="button" className="w-full text-left text-[11px]" disabled={disabled} onClick={onPress}>
        {label}
      </button>
      <input
        value={bind}
        onChange={(event) => onBind(event.target.value)}
        disabled={disabled}
        aria-label={`${label} key`}
        className="mt-1 w-full rounded-sm border border-cyan-300/15 bg-black/30 px-1 py-0.5 text-[11px]"
      />
    </div>
  );
}

function PowerCard({
  title,
  on,
  bind,
  disabled,
  onBind,
  onPress,
}: {
  title: string;
  on: boolean | null;
  bind: string;
  disabled: boolean;
  onBind: (value: string) => void;
  onPress: () => void;
}) {
  return (
    <div className={`rounded-sm border p-2 ${on === false ? "border-red-400/40 bg-red-950/30" : "border-cyan-300/15"}`}>
      <p className="text-[11px] tracking-wide text-cyan-50/60 uppercase">{title}</p>
      <p className="mt-1 text-sm">{on == null ? "Not reported" : on ? "On" : "Off"}</p>
      <input
        value={bind}
        onChange={(event) => onBind(event.target.value)}
        disabled={disabled}
        aria-label={`${title} key`}
        className="mt-2 w-full rounded-sm border border-cyan-300/15 bg-black/30 px-1 py-0.5 text-[11px]"
      />
      <button type="button" className="cockpit-tab mt-1 w-full" disabled={disabled} onClick={onPress}>
        Press bind
      </button>
    </div>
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

function percent(value: number | null): string | null {
  if (value == null) return null;
  return `${Math.round(value * 100)}%`;
}

function yesNo(value: boolean | null): string | null {
  if (value == null) return null;
  return value ? "Yes" : "No";
}
