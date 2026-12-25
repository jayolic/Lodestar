"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LodestarMark } from "@/components/lodestar-mark";
import { BodyLocations } from "@/components/body-locations";
import { StarMap } from "@/components/star-map";
import { TelemetryReadout } from "@/components/telemetry-readout";
import { usePlayerFix } from "@/components/use-player-fix";
import { parseGameLog } from "@/lib/gamelog";
import { displayTitle } from "@/lib/names";
import { formatChance, missionOdds } from "@/lib/odds";
import { applyLogEvents } from "@/lib/session-log";
import {
  OVERLAY_HOTKEY,
  defaultOverlayState,
  readOverlayState,
  saveOverlayState,
  type OverlayState,
  type OverlayWidget,
} from "@/lib/overlay-state";
import { resolvePlayerBody } from "@/lib/locate";
import { loadState, ownedKeys, readSavedRaw } from "@/lib/storage";
import { COMMUNITY_TOOLS } from "@/lib/tools";
import type { TelemetrySnapshot } from "@/lib/telemetry-types";
import type { AcceptedContract, MapBody, MapPlace, MissionDetail, OwnedBlueprint, SystemMap } from "@/lib/types";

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

export function OverlayStage() {
  const saved = useSyncExternalStore(subscribeSave, readSave, () => EMPTY_SAVE);
  const overlay = useSyncExternalStore(subscribeOverlay, readOverlay, () => SERVER_OVERLAY);
  const desktop = typeof window !== "undefined" && Boolean(window.lodestar?.desktop);
  const hoverCount = useRef(0);

  useEffect(() => {
    document.documentElement.classList.toggle("overlay-desktop", desktop);
    document.body.classList.toggle("overlay-desktop", desktop);
    if (desktop) {
      document.documentElement.style.background = "transparent";
      document.body.style.background = "transparent";
    }
    return () => {
      document.documentElement.classList.remove("overlay-desktop");
      document.body.classList.remove("overlay-desktop");
    };
  }, [desktop]);

  useEffect(() => {
    const desktopApi = window.lodestar;
    if (!desktopApi) return;
    let cancelled = false;
    const stop = desktopApi.onLogChunk((chunk) => {
      if (chunk.reset) return;
      const events = parseGameLog(chunk.text);
      if (events.length > 0) applyLogEvents(events);
    });
    void desktopApi.getLogSnapshot().then((snapshot) => {
      if (cancelled || !snapshot?.text) return;
      const events = parseGameLog(snapshot.text);
      if (events.length > 0) applyLogEvents(events);
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  function setInteractive(active: boolean) {
    if (!window.lodestar?.setOverlayInteractive) return;
    hoverCount.current = Math.max(0, hoverCount.current + (active ? 1 : -1));
    void window.lodestar.setOverlayInteractive(hoverCount.current > 0);
  }

  function update(next: OverlayState) {
    saveOverlayState(next);
  }

  function patchWidget(id: string, patch: Partial<OverlayWidget>) {
    update({
      ...overlay,
      widgets: overlay.widgets.map((widget) => (widget.id === id ? { ...widget, ...patch } : widget)),
    });
  }

  const visible = overlay.widgets.filter((widget) => widget.visible);

  return (
    <div className={`relative min-h-dvh ${desktop ? "bg-transparent" : "bg-[#070b10]"} text-[#e7eef3]`}>
      {!desktop ? (
        <p className="pointer-events-none absolute right-4 bottom-4 max-w-xs text-right text-xs text-cyan-50/55">
          Drag a widget by its title. {OVERLAY_HOTKEY} opens the editor in the desktop app.
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="pointer-events-none absolute top-6 left-6 max-w-xs text-sm text-cyan-50/70">
          No widgets are showing. Press {OVERLAY_HOTKEY} to open the overlay editor.
        </p>
      ) : null}
      {visible.map((widget) => (
        <WidgetCard
          key={widget.id}
          widget={widget}
          opacity={overlay.opacity}
          locked={overlay.locked}
          contracts={saved.contracts}
          owned={saved.owned}
          onHover={setInteractive}
          onChange={(patch) => patchWidget(widget.id, patch)}
        />
      ))}
    </div>
  );
}

function WidgetCard({
  widget,
  opacity,
  locked,
  contracts,
  owned,
  onHover,
  onChange,
}: {
  widget: OverlayWidget;
  opacity: number;
  locked: boolean;
  contracts: AcceptedContract[];
  owned: OwnedBlueprint[];
  onHover: (active: boolean) => void;
  onChange: (patch: Partial<OverlayWidget>) => void;
}) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  return (
    <section
      className="absolute overflow-hidden rounded-2xl border border-cyan-100/20 shadow-[0_12px_40px_rgba(0,0,0,0.35)]"
      style={{
        left: widget.x,
        top: widget.y,
        width: widget.width,
        background: `rgba(8, 16, 22, ${opacity})`,
      }}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      <header
        className={`flex items-center gap-2 px-3 py-2 ${locked ? "" : "cursor-grab active:cursor-grabbing"}`}
        onPointerDown={(event) => {
          if (locked || event.button !== 0) return;
          if ((event.target as HTMLElement).closest("button")) return;
          drag.current = { dx: event.clientX - widget.x, dy: event.clientY - widget.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const x = Math.max(0, Math.min(window.innerWidth - 80, event.clientX - drag.current.dx));
          const y = Math.max(0, Math.min(window.innerHeight - 36, event.clientY - drag.current.dy));
          onChange({ x, y });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <LodestarMark className="size-4" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{widget.title}</h2>
        <button
          className="rounded-md px-1.5 text-xs text-cyan-50/70 hover:bg-white/10"
          onClick={() => onChange({ minimized: !widget.minimized })}
          aria-label={widget.minimized ? `Expand ${widget.title}` : `Minimize ${widget.title}`}
        >
          {widget.minimized ? "Show" : "Min"}
        </button>
        <button
          className="rounded-md px-1.5 text-xs text-cyan-50/70 hover:bg-white/10"
          onClick={() => onChange({ visible: false, minimized: false })}
          aria-label={`Hide ${widget.title}`}
        >
          Hide
        </button>
      </header>
      {widget.minimized ? null : (
        <div className="max-h-[70vh] overflow-auto px-3 pb-3">
          <WidgetBody id={widget.id} contracts={contracts} owned={owned} />
        </div>
      )}
    </section>
  );
}

export function WidgetBody({
  id,
  contracts,
  owned,
}: {
  id: string;
  contracts: AcceptedContract[];
  owned: OwnedBlueprint[];
}) {
  if (id === "contracts") return <ContractsWidget contracts={contracts} owned={owned} />;
  if (id === "ship") return <ShipWidget />;
  if (id === "trade") return <TradeWidget />;
  if (id === "map") return <MapWidget />;
  const tool = COMMUNITY_TOOLS.find((item) => `tool:${item.id}` === id);
  if (!tool) return <p className="text-xs text-cyan-50/60">This widget is unavailable.</p>;
  return (
    <div>
      <p className="text-xs leading-5 text-cyan-50/70">{tool.summary}</p>
      <a
        className="mt-2 inline-flex rounded-full bg-cyan-200 px-3 py-1 text-xs font-medium text-[#071016]"
        href={tool.href}
        target="_blank"
        rel="noreferrer"
      >
        Open {tool.name}
      </a>
    </div>
  );
}

function ContractsWidget({ contracts, owned }: { contracts: AcceptedContract[]; owned: OwnedBlueprint[] }) {
  const active = useMemo(() => contracts.filter((contract) => contract.status === "active"), [contracts]);
  const [details, setDetails] = useState<Record<string, MissionDetail[]>>({});
  const keys = ownedKeys(owned);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const next: Record<string, MissionDetail[]> = {};
      for (const contract of active) {
        if (contract.missionUuids.length > 0) {
          const missions = await Promise.all(
            contract.missionUuids.map(async (uuid) => {
              const response = await fetch(`/api/missions/${uuid}`);
              const payload = await response.json();
              return response.ok ? (payload.mission as MissionDetail) : null;
            }),
          );
          next[contract.id] = missions.filter((mission): mission is MissionDetail => Boolean(mission));
          continue;
        }
        const response = await fetch(`/api/match?title=${encodeURIComponent(contract.title)}`);
        const payload = await response.json();
        if (response.ok) next[contract.id] = payload.missions ?? [];
      }
      if (!cancelled) setDetails(next);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [active]);

  if (active.length === 0) {
    return <p className="text-sm text-cyan-50/65">No accepted contract yet. Accept one in game and Lodestar reads it from Game.log.</p>;
  }

  return (
    <ul className="space-y-3">
      {active.map((contract) => {
        const matches = details[contract.id] ?? [];
        const mission =
          matches.find((item) => contract.missionUuids.includes(item.uuid)) ?? (matches.length === 1 ? matches[0] : null);
        const odds = mission ? missionOdds(mission.pools, keys) : null;
        return (
          <li key={contract.id}>
            <p className="text-sm font-medium">{displayTitle(contract.title)}</p>
            {odds ? (
              <p className="text-xs text-cyan-50/70">
                {odds.missingCount} still needed · any new blueprint {formatChance(odds.anyNewChance)}
              </p>
            ) : (
              <p className="text-xs text-cyan-50/55">
                {matches.length > 1 ? "Several contracts share this title. Pick one in the main window." : "Looking up drop odds…"}
              </p>
            )}
            {odds?.pools[0]?.items
              .filter((item) => !item.owned)
              .slice(0, 4)
              .map((item) => (
                <p key={item.uuid} className="text-xs text-cyan-50/80">
                  {item.name} · {formatChance(item.chance)}
                </p>
              ))}
          </li>
        );
      })}
    </ul>
  );
}

function ShipWidget() {
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/telemetry");
        const payload = (await response.json()) as TelemetrySnapshot;
        if (!cancelled) setTelemetry(payload);
      } catch {
        if (!cancelled) setTelemetry(null);
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 700);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);
  return <TelemetryReadout snapshot={telemetry} />;
}

function TradeWidget() {
  const [query, setQuery] = useState("Gold");
  const [status, setStatus] = useState("Type a commodity.");
  const [rows, setRows] = useState<string[]>([]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void fetch(`/api/trade?commodity=${encodeURIComponent(query.trim() || "Gold")}`)
        .then(async (response) => {
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error ?? "UEX is unavailable");
          const lookup = payload.lookup as
            | { buys?: { terminal: string; priceBuy: number }[]; sells?: { terminal: string; priceSell: number }[] }
            | null;
          if (!lookup) {
            setRows([]);
            setStatus("No UEX price for that commodity.");
            return;
          }
          const buys = (lookup.buys ?? []).slice(0, 3).map((row) => `Buy ${row.priceBuy} · ${row.terminal}`);
          const sells = (lookup.sells ?? []).slice(0, 3).map((row) => `Sell ${row.priceSell} · ${row.terminal}`);
          setRows([...buys, ...sells]);
          setStatus(buys.length + sells.length === 0 ? "No reported prices yet." : "UEX player reports");
        })
        .catch((error: unknown) => {
          setRows([]);
          setStatus(error instanceof Error ? error.message : "UEX is unavailable");
        });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [query]);

  return (
    <div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="mb-2 w-full rounded-lg border border-cyan-100/20 bg-white/5 px-2 py-1 text-sm"
        aria-label="Commodity"
      />
      <p className="text-xs text-cyan-50/60">{status}</p>
      <ul className="mt-1 space-y-1">
        {rows.map((row) => (
          <li key={row} className="text-xs text-cyan-50/85">
            {row}
          </li>
        ))}
      </ul>
    </div>
  );
}

function MapWidget() {
  const fix = usePlayerFix();
  const system = fix?.system ?? "stanton";
  const [map, setMap] = useState<SystemMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MapBody | null>(null);
  const [menu, setMenu] = useState<MapBody | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/map?system=${system}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Map unavailable");
        if (!cancelled) setMap(payload);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "Map unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [system]);

  const player = resolvePlayerBody(map?.bodies ?? [], fix);

  if (error) return <p className="text-xs text-amber-100">{error}</p>;
  if (!map || map.system !== system) return <p className="text-xs text-cyan-50/60">Plotting {system}…</p>;
  return (
    <div>
      <div className="relative h-72 overflow-hidden rounded-xl">
        <StarMap
          mode={system}
          bodies={map.bodies ?? []}
          galaxy={[]}
          selectedUuid={selected?.uuid ?? null}
          highlightNames={[]}
          showOutposts={false}
          playerUuid={player?.uuid ?? null}
          playerLabel={fix?.label ?? null}
          onSelectBody={(body) => {
            setSelected(body);
            setMenu(body.type === "Planet" || body.type === "Moon" ? body : null);
          }}
          onSelectSystem={() => undefined}
        />
        {menu ? (
          <BodyLocations
            name={menu.name}
            type={menu.type}
            system={menu.system}
            places={(map.places ?? []).filter(
              (place) => place.name !== menu.name && place.path.some((part) => part.toLowerCase() === menu.name.toLowerCase()),
            )}
            onClose={() => {
              setMenu(null);
              setSelected(null);
            }}
            onPick={(place: MapPlace) => {
              const body =
                map.bodies.find((item) => item.uuid === place.uuid) ??
                ({
                  uuid: place.uuid,
                  name: place.name,
                  type: place.type,
                  system: place.system,
                  parentUuid: place.parentUuid,
                  x: menu.x,
                  y: menu.y,
                  z: menu.z,
                  jump: place.type === "Jump",
                } satisfies MapBody);
              setSelected(body);
              setMenu(place.type === "Planet" || place.type === "Moon" ? body : menu);
            }}
          />
        ) : null}
      </div>
      <p className="mt-2 text-xs text-cyan-50/70">
        {fix ? `You · ${fix.label}` : "Waiting for your location from Game.log."}
      </p>
      <p className="text-xs text-cyan-50/55">{selected ? selected.name : "Select a planet to see its locations."}</p>
    </div>
  );
}
