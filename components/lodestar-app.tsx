"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Coins,
  Crosshair,
  FolderOpen,
  Map as MapIcon,
  Orbit,
  PictureInPicture2,
  Radio,
  ScrollText,
  Search,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { LodestarMark } from "@/components/lodestar-mark";
import { OverlayHud } from "@/components/overlay-hud";
import { BodyLocations } from "@/components/body-locations";
import { StarMap } from "@/components/star-map";
import { TelemetryReadout } from "@/components/telemetry-readout";
import { ToolsPanel } from "@/components/tools-panel";
import { TradePanel, type RankedRoute } from "@/components/trade-panel";
import { resolveTradeEndpoint, systemId } from "@/lib/trade-map";
import type { StarMapRoute } from "@/components/star-map";
import { usePlayerFix } from "@/components/use-player-fix";
import { applyLogEvents } from "@/lib/contracts";
import { parseGameLog, type LogEvent } from "@/lib/gamelog";
import { EMPTY_WATCH, readLogAdvance, type LogWatchCursor } from "@/lib/log-watch";
import { resolvePlayerBody } from "@/lib/locate";
import { displayTitle, normalizeName } from "@/lib/names";
import { formatChance, missionOdds } from "@/lib/odds";
import { SAMPLE_GAME_LOG } from "@/lib/sample-log";
import { loadState, ownedKeys, saveState, upsertOwned } from "@/lib/storage";
import { toolSearchUrl } from "@/lib/tools";
import type { TelemetrySnapshot } from "@/lib/telemetry-types";
import type {
  AcceptedContract,
  BlueprintDetail,
  BlueprintSummary,
  GalaxySystem,
  GameVersion,
  LocationDetail,
  LogStatus,
  MapBody,
  MapPlace,
  MissionDetail,
  MissionSummary,
  OwnedBlueprint,
  StarSystemId,
  SystemMap,
} from "@/lib/types";

type Panel = "contracts" | "blueprints" | "trade" | "tools" | "log" | "ship";
type MapMode = "galaxy" | StarSystemId;

const SYSTEMS: { id: MapMode; label: string }[] = [
  { id: "galaxy", label: "Galaxy" },
  { id: "stanton", label: "Stanton" },
  { id: "pyro", label: "Pyro" },
  { id: "nyx", label: "Nyx" },
];

export function LodestarApp() {
  const [version, setVersion] = useState<GameVersion | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<MapMode>("stanton");
  const [mapOpen, setMapOpen] = useState(true);
  const [tradeRoute, setTradeRoute] = useState<RankedRoute | null>(null);
  const [systemMap, setSystemMap] = useState<SystemMap | null>(null);
  const [galaxy, setGalaxy] = useState<GalaxySystem[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapLoading, setMapLoading] = useState(true);
  const [showOutposts, setShowOutposts] = useState(false);
  const [selectedBody, setSelectedBody] = useState<MapBody | null>(null);
  const [menuBody, setMenuBody] = useState<MapBody | null>(null);
  const [menuParent, setMenuParent] = useState<MapBody | null>(null);
  const [location, setLocation] = useState<LocationDetail | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const playerFix = usePlayerFix();

  const [panel, setPanel] = useState<Panel>("contracts");
  const [query, setQuery] = useState("");
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [missionTotal, setMissionTotal] = useState(0);
  const [missionPage, setMissionPage] = useState(1);
  const [missionLastPage, setMissionLastPage] = useState(1);
  const [missionLocation, setMissionLocation] = useState<string | null>(null);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [missionLoading, setMissionLoading] = useState(false);
  const [openMission, setOpenMission] = useState<MissionDetail | null>(null);

  const [blueprints, setBlueprints] = useState<BlueprintSummary[]>([]);
  const [blueprintTotal, setBlueprintTotal] = useState(0);
  const [blueprintPage, setBlueprintPage] = useState(1);
  const [blueprintLastPage, setBlueprintLastPage] = useState(1);
  const [blueprintError, setBlueprintError] = useState<string | null>(null);
  const [blueprintLoading, setBlueprintLoading] = useState(false);
  const [openBlueprint, setOpenBlueprint] = useState<BlueprintDetail | null>(null);

  const [owned, setOwned] = useState<OwnedBlueprint[]>([]);
  const [contracts, setContracts] = useState<AcceptedContract[]>([]);
  const [showUnreleased, setShowUnreleased] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [details, setDetails] = useState<Record<string, MissionDetail[]>>({});
  const [matchErrors, setMatchErrors] = useState<Record<string, string>>({});

  const [logStatus, setLogStatus] = useState<LogStatus>({
    mode: "idle",
    label: "Looking for Game.log",
    detail: "Lodestar reads Game.log automatically when Star Citizen has written it.",
  });
  const [compact, setCompact] = useState(false);
  const [mobilePane, setMobilePane] = useState<"map" | "tools">("tools");
  const [telemetryOn, setTelemetryOn] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const watchTimer = useRef<number | null>(null);
  const watchCursor = useRef<LogWatchCursor>({ ...EMPTY_WATCH });
  const directoryHandle = useRef<FileSystemDirectoryHandle | null>(null);
  const watchBusy = useRef(false);

  const keys = useMemo(() => ownedKeys(owned), [owned]);

  useEffect(() => {
    const saved = loadState();
    setOwned(saved.owned);
    setContracts(saved.contracts);
    setShowUnreleased(saved.showUnreleased);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveState({
      owned: owned.filter((item) => item.source !== "sample"),
      contracts: contracts.filter((item) => item.source !== "sample"),
      showUnreleased,
    });
  }, [owned, contracts, showUnreleased, hydrated]);

  useEffect(() => {
    function reload() {
      const saved = loadState();
      setOwned(saved.owned);
      setContracts(saved.contracts);
      setShowUnreleased(saved.showUnreleased);
    }
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/status")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not load the 5.0 data");
        if (!cancelled) setVersion(payload.version);
      })
      .catch((error: unknown) => {
        if (!cancelled) setBootError(error instanceof Error ? error.message : "5.0 data unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setMapLoading(true);
    setMapError(null);
    const url = mapMode === "galaxy" ? "/api/map?system=galaxy" : `/api/map?system=${mapMode}`;
    fetch(url)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Map unavailable");
        if (cancelled) return;
        if (mapMode === "galaxy") setGalaxy(payload.systems ?? []);
        else setSystemMap(payload);
      })
      .catch((error: unknown) => {
        if (!cancelled) setMapError(error instanceof Error ? error.message : "Map unavailable");
      })
      .finally(() => {
        if (!cancelled) setMapLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mapMode]);

  useEffect(() => {
    if (!selectedBody) {
      setLocation(null);
      return;
    }
    let cancelled = false;
    setLocationError(null);
    fetch(`/api/locations/${selectedBody.uuid}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Location unavailable");
        if (!cancelled) setLocation(payload.location);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLocation(null);
          setLocationError(error instanceof Error ? error.message : "Location unavailable");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBody]);

  const loadMissions = useCallback(async (text: string, system: MapMode, page: number, location: string | null) => {
    setMissionLoading(true);
    setMissionError(null);
    const params = new URLSearchParams();
    if (text.trim()) params.set("q", text.trim());
    if (system !== "galaxy") params.set("system", system[0].toUpperCase() + system.slice(1));
    if (location) params.set("location", location);
    if (showUnreleased) params.set("unreleased", "1");
    params.set("page", String(page));
    try {
      const response = await fetch(`/api/missions?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Mission search failed");
      setMissions(payload.missions ?? []);
      setMissionTotal(payload.total ?? 0);
      setMissionPage(payload.page ?? page);
      setMissionLastPage(payload.lastPage ?? 1);
    } catch (error) {
      setMissions([]);
      setMissionError(error instanceof Error ? error.message : "Mission search failed");
    } finally {
      setMissionLoading(false);
    }
  }, [showUnreleased]);

  const loadBlueprints = useCallback(async (text: string, page: number) => {
    setBlueprintLoading(true);
    setBlueprintError(null);
    const params = new URLSearchParams();
    if (text.trim()) params.set("q", text.trim());
    params.set("page", String(page));
    try {
      const response = await fetch(`/api/blueprints?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Blueprint search failed");
      setBlueprints(payload.blueprints ?? []);
      setBlueprintTotal(payload.total ?? 0);
      setBlueprintPage(payload.page ?? page);
      setBlueprintLastPage(payload.lastPage ?? 1);
    } catch (error) {
      setBlueprints([]);
      setBlueprintError(error instanceof Error ? error.message : "Blueprint search failed");
    } finally {
      setBlueprintLoading(false);
    }
  }, []);

  useEffect(() => {
    setMissionPage(1);
    setBlueprintPage(1);
  }, [query, mapMode, panel]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (panel === "contracts") void loadMissions(query, mapMode, missionPage, missionLocation);
      if (panel === "blueprints") void loadBlueprints(query, blueprintPage);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [panel, query, mapMode, missionPage, missionLocation, blueprintPage, showUnreleased, loadMissions, loadBlueprints]);

  const resolveContract = useCallback(async (contract: AcceptedContract) => {
    if (details[contract.id] || matchErrors[contract.id]) return;
    try {
      if (contract.missionUuids.length > 0) {
        const missionsForTitle = await Promise.all(
          contract.missionUuids.map(async (uuid) => {
            const response = await fetch(`/api/missions/${uuid}`);
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error ?? "Could not reload contract");
            return payload.mission as MissionDetail;
          }),
        );
        setDetails((current) => ({ ...current, [contract.id]: missionsForTitle }));
        return;
      }

      const response = await fetch(`/api/match?title=${encodeURIComponent(contract.title)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not match contract");
      const missionsForTitle = (payload.missions ?? []) as MissionDetail[];
      setDetails((current) => ({ ...current, [contract.id]: missionsForTitle }));
      if (missionsForTitle.length === 1) {
        setContracts((current) =>
          current.map((item) =>
            item.id === contract.id ? { ...item, missionUuids: [missionsForTitle[0].uuid] } : item,
          ),
        );
      }
    } catch (error) {
      setMatchErrors((current) => ({
        ...current,
        [contract.id]: error instanceof Error ? error.message : "Could not match contract",
      }));
    }
  }, [details, matchErrors]);

  useEffect(() => {
    for (const contract of contracts) {
      if (contract.status === "active") void resolveContract(contract);
    }
  }, [contracts, resolveContract]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "/" && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    return () => {
      if (watchTimer.current) window.clearInterval(watchTimer.current);
    };
  }, []);

  useEffect(() => {
    const desktop = window.lodestar;
    if (!desktop) return;
    let cancelled = false;
    const stop = desktop.onLogChunk((chunk) => {
      if (!chunk.text) return;
      const events = parseGameLog(chunk.text);
      if (events.length > 0) applyEvents(events, "log");
    });
    void desktop.getLogSnapshot().then((snapshot) => {
      if (cancelled || !snapshot) return;
      const events = parseGameLog(snapshot.text);
      if (events.length > 0) applyEvents(events, "log");
      setLogStatus({
        mode: "watching",
        label: "Reading Game.log",
        detail: snapshot.path,
      });
    });
    const statusTimer = window.setInterval(() => {
      void desktop.getWatchStatus().then((status) => {
        if (cancelled) return;
        if (status) {
          setLogStatus({
            mode: "watching",
            label: "Reading Game.log",
            detail: status.path,
          });
          return;
        }
        setLogStatus((current) =>
          current.mode === "watching"
            ? {
                mode: "idle",
                label: "Looking for Game.log",
                detail: "Lodestar reads Game.log automatically when Star Citizen has written it.",
              }
            : current,
        );
      });
    }, 2000);
    return () => {
      cancelled = true;
      stop();
      window.clearInterval(statusTimer);
    };
  }, []);

  const visibleMissions = missions.filter(
    (mission) =>
      (showUnreleased || (mission.released && !mission.notForRelease)) && !isPlaceholderTitle(mission.title),
  );
  const duplicateTitles = new Set(
    visibleMissions
      .map((mission) => mission.title)
      .filter((title, index, all) => all.indexOf(title) !== index),
  );

  function applyEvents(events: LogEvent[], source: AcceptedContract["source"]) {
    setContracts((current) => applyLogEvents(current, events, source));

    setOwned((current) => {
      let next = current;
      for (const event of events) {
        if (event.type === "blueprint") {
          next = upsertOwned(next, event.name, source === "sample" ? "sample" : "log", event.at);
        }
      }
      return next;
    });
  }

  async function ingestText(text: string, source: AcceptedContract["source"], label: string) {
    const events = parseGameLog(text);
    applyEvents(events, source);
    const contractsFound = events.filter((event) => event.type === "contract_accepted").length;
    const blueprintsFound = events.filter((event) => event.type === "blueprint").length;
    setLogStatus({
      mode: source === "sample" ? "sample" : "imported",
      label,
      detail: `${contractsFound} contracts accepted, ${blueprintsFound} blueprints in this read.`,
    });
    setPanel("contracts");
    setMobilePane("tools");
  }

  async function watchLiveFolder() {
    if (window.lodestar) {
      const result = await window.lodestar.watchLog();
      if (!result) return;
      setLogStatus({
        mode: "watching",
        label: "Watching Game.log",
        detail: result.path,
      });
      return;
    }
    const picker = window.showDirectoryPicker;
    if (!picker) {
      setLogStatus({
        mode: "unsupported",
        label: "Folder watch unavailable",
        detail: "Use Chrome or Edge, or drop a Game.log file instead.",
      });
      return;
    }
    try {
      const directory = await picker({ mode: "read" });
      await directory.getFileHandle("Game.log");
      directoryHandle.current = directory;
      watchCursor.current = { ...EMPTY_WATCH };
      if (watchTimer.current) window.clearInterval(watchTimer.current);
      setLogStatus({
        mode: "watching",
        label: "Watching Game.log",
        detail: "New contracts and blueprints stay in this browser.",
      });
      await pollLog();
      watchTimer.current = window.setInterval(() => {
        void pollLog();
      }, 2000);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setLogStatus({
        mode: "idle",
        label: "Could not open Game.log",
        detail: "Pick the StarCitizen LIVE folder, the one that contains Game.log.",
      });
    }
  }

  async function pollLog() {
    const directory = directoryHandle.current;
    if (!directory || watchBusy.current) return;
    watchBusy.current = true;
    try {
      const handle = await directory.getFileHandle("Game.log");
      const file = await handle.getFile();
      const next = await readLogAdvance(file, watchCursor.current);
      watchCursor.current = next.cursor;
      if (!next.text) return;
      const events = parseGameLog(next.text);
      if (events.length > 0) applyEvents(events, "log");
    } catch {
      // Game.log is rotated on every launch. Keep watching and pick up the new file.
    } finally {
      watchBusy.current = false;
    }
  }

  async function pinMission(mission: MissionSummary | MissionDetail) {
    const already = contracts.find(
      (item) => item.status === "active" && item.missionUuids.includes(mission.uuid),
    );
    if (already) return;

    const contract: AcceptedContract = {
      id: crypto.randomUUID(),
      title: mission.title,
      acceptedAt: new Date().toISOString(),
      source: "manual",
      status: "active",
      missionUuids: [mission.uuid],
      logMissionId: null,
    };
    setContracts((current) => [contract, ...current]);
    setPanel("contracts");
    setMobilePane("tools");

    try {
      const detail =
        "pools" in mission
          ? mission
          : await fetch(`/api/missions/${mission.uuid}`).then(async (response) => {
              const payload = await response.json();
              if (!response.ok) throw new Error(payload.error ?? "Could not open contract");
              return payload.mission as MissionDetail;
            });
      setDetails((current) => ({ ...current, [contract.id]: [detail] }));
    } catch (error) {
      setMatchErrors((current) => ({
        ...current,
        [contract.id]: error instanceof Error ? error.message : "Could not open contract",
      }));
    }
  }

  async function openMissionDetail(uuid: string) {
    const response = await fetch(`/api/missions/${uuid}`);
    const payload = await response.json();
    if (!response.ok) {
      setMissionError(payload.error ?? "Could not open contract");
      return;
    }
    setOpenMission(payload.mission);
  }

  async function openBlueprintDetail(uuid: string) {
    const response = await fetch(`/api/blueprints/${uuid}`);
    const payload = await response.json();
    if (!response.ok) {
      setBlueprintError(payload.error ?? "Could not open blueprint");
      return;
    }
    setOpenBlueprint(payload.blueprint);
  }

  function toggleOwned(name: string) {
    const key = normalizeName(name);
    setOwned((current) => {
      if (current.some((item) => item.key === key)) return current.filter((item) => item.key !== key);
      return upsertOwned(current, name, "manual", new Date().toISOString());
    });
  }

  useEffect(() => {
    if (!telemetryOn) return;
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/telemetry");
        const payload = (await response.json()) as TelemetrySnapshot;
        if (!cancelled) setTelemetry(payload);
      } catch {
        if (!cancelled) {
          setTelemetry({
            connected: false,
            localOnly: true,
            error: "Could not reach the telemetry reader.",
            updatedAt: null,
            gameState: null,
            player: null,
            location: null,
            jurisdiction: null,
            crimeStat: null,
            health: null,
            oxygen: null,
            trackedContract: null,
            trackedObjective: null,
            vehicle: null,
            speed: null,
            shield: null,
            hull: null,
            quantum: null,
            quantumDestination: null,
            landed: null,
          });
        }
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [telemetryOn]);

  async function connectShip() {
    setTelemetryBusy(true);
    try {
      const response = await fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase }),
      });
      const payload = (await response.json()) as TelemetrySnapshot & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not connect telemetry");
      setTelemetry(payload);
      setTelemetryOn(true);
    } catch (error) {
      setTelemetryOn(false);
      setTelemetry({
        connected: false,
        localOnly: true,
        error: error instanceof Error ? error.message : "Could not connect telemetry",
        updatedAt: null,
        gameState: null,
        player: null,
        location: null,
        jurisdiction: null,
        crimeStat: null,
        health: null,
        oxygen: null,
        trackedContract: null,
        trackedObjective: null,
        vehicle: null,
        speed: null,
        shield: null,
        hull: null,
        quantum: null,
        quantumDestination: null,
        landed: null,
      });
    } finally {
      setTelemetryBusy(false);
    }
  }

  async function disconnectShip() {
    await fetch("/api/telemetry", { method: "DELETE" });
    setTelemetryOn(false);
    setTelemetry(null);
    setPassphrase("");
  }

  async function openOverlay() {
    if (window.lodestar) {
      const opened = await window.lodestar.openOverlay();
      if (!opened) {
        setLogStatus({
          mode: "idle",
          label: "Overlay did not open",
          detail: "Lodestar could not open the overlay window.",
        });
      }
      return;
    }
    const pip = window.documentPictureInPicture;
    if (pip) {
      const next = await pip.requestWindow({ width: 380, height: 680 });
      copyStyles(next);
      next.document.body.style.margin = "0";
      next.document.body.style.background = "#070b10";
      next.document.body.style.color = "#e7eef3";
      next.document.documentElement.className = document.documentElement.className;
      next.document.body.style.fontFamily = "ui-sans-serif, system-ui, sans-serif";
      next.addEventListener("pagehide", () => setPipWindow(null));
      setPipWindow(next);
      return;
    }
    window.open("/overlay", "lodestar-overlay", "popup=yes,width=400,height=720");
  }

  const highlightNames = openMission?.locations.map((item) => item.name) ?? [];
  const activeContracts = contracts.filter((contract) => contract.status === "active");
  const showAccepted = panel === "contracts" || (panel === "blueprints" && activeContracts.length > 0);
  const plottedRoute = useMemo<StarMapRoute | null>(() => {
    if (!tradeRoute) return null;
    const buy = resolveTradeEndpoint(
      tradeRoute.buy.place,
      tradeRoute.buy.system,
      systemMap?.bodies ?? [],
      systemMap?.places ?? [],
      [tradeRoute.buy.moon, tradeRoute.buy.orbit, tradeRoute.buy.planet],
    );
    const sell = resolveTradeEndpoint(
      tradeRoute.sell.place,
      tradeRoute.sell.system,
      systemMap?.bodies ?? [],
      systemMap?.places ?? [],
      [tradeRoute.sell.moon, tradeRoute.sell.orbit, tradeRoute.sell.planet],
    );
    return {
      buyUuid: buy.uuid,
      sellUuid: sell.uuid,
      buyLabel: tradeRoute.buy.place,
      sellLabel: tradeRoute.sell.place,
      buySystem: buy.system ?? systemId(tradeRoute.buy.system),
      sellSystem: sell.system ?? systemId(tradeRoute.sell.system),
    };
  }, [tradeRoute, systemMap]);

  const showTradeRoute = useCallback((route: RankedRoute | null) => {
    setTradeRoute(route);
    if (!route) return;
    setMapOpen(true);
    setMobilePane("map");
    const buySystem = systemId(route.buy.system);
    const sellSystem = systemId(route.sell.system);
    if (buySystem && sellSystem && buySystem !== sellSystem) setMapMode("galaxy");
    else if (buySystem) setMapMode(buySystem);
    else if (sellSystem) setMapMode(sellSystem);
  }, []);

  return (
    <div className="flex h-dvh max-w-full flex-col overflow-x-hidden bg-[#070b10] text-[#e7eef3]">
      <header className="flex flex-wrap items-center gap-3 border-b border-cyan-200/15 px-3 py-2 md:px-4">
        <div className="mr-auto flex items-center gap-2.5">
          <LodestarMark className="size-9" />
          <div>
            <p className="font-mono text-[10px] tracking-[0.28em] text-cyan-200/70 uppercase">Star Citizen 5.0</p>
            <h1 className="text-lg leading-none font-semibold tracking-wide">Lodestar</h1>
          </div>
        </div>
        <div className="relative min-w-[220px] flex-1 md:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-cyan-100/50" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setMissionLocation(null);
              setMissionPage(1);
              setBlueprintPage(1);
            }}
            placeholder="Search contracts, blueprints, places"
            className="border-cyan-200/20 bg-white/5 pl-8 text-sm"
            aria-label="Search"
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-cyan-50/70">
          <span className="rounded-full border border-cyan-200/20 px-2 py-1 font-mono">
            {version ? version.code : bootError ? "Data offline" : "Loading patch"}
          </span>
          <span className="hidden rounded-full border border-cyan-200/20 px-2 py-1 sm:inline">
            {owned.length} owned
          </span>
          {playerFix ? (
            <span className="hidden rounded-full border border-amber-200/30 px-2 py-1 text-amber-100 md:inline">
              You · {playerFix.label}
            </span>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => void openOverlay()}>
            <PictureInPicture2 />
            Overlay
          </Button>
          <span className="hidden rounded-full border border-cyan-200/20 px-2 py-1 lg:inline">F6 overlay · F7 main</span>
          <Button size="sm" variant={compact ? "default" : "outline"} onClick={() => setCompact((value) => !value)}>
            {compact ? "Full deck" : "Compact"}
          </Button>
          <Button
            size="sm"
            variant={mapOpen ? "outline" : "default"}
            onClick={() => {
              setMapOpen((open) => !open);
              setMobilePane(mapOpen ? "tools" : "map");
            }}
          >
            <MapIcon />
            {mapOpen ? "Hide map" : "Show map"}
          </Button>
        </div>
      </header>

      {bootError ? (
        <div className="border-b border-amber-300/30 bg-amber-300/10 px-4 py-2 text-sm text-amber-100">
          5.0 data is unavailable: {bootError}.
        </div>
      ) : null}

      {mapOpen ? (
        <div className="flex gap-2 border-b border-cyan-200/10 px-3 py-2 md:hidden">
          <Button size="sm" variant={mobilePane === "map" ? "default" : "outline"} onClick={() => setMobilePane("map")}>
            <MapIcon /> Map
          </Button>
          <Button size="sm" variant={mobilePane === "tools" ? "default" : "outline"} onClick={() => setMobilePane("tools")}>
            <ScrollText /> Contracts
          </Button>
        </div>
      ) : null}

      <main
        className={`grid min-h-0 min-w-0 flex-1 overflow-x-hidden ${
          mapOpen ? "md:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.9fr)]" : "md:grid-cols-1"
        }`}
      >
        <section
          className={`relative min-h-0 min-w-0 border-r border-cyan-200/10 ${
            mapOpen && mobilePane === "map" ? "block" : "hidden"
          } ${mapOpen ? "md:block" : "md:hidden"}`}
        >
          <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-1">
            {SYSTEMS.map((system) => (
              <Button
                key={system.id}
                size="xs"
                variant={mapMode === system.id ? "default" : "outline"}
                onClick={() => {
                  setMapMode(system.id);
                  setMissionLocation(null);
                  setMissionPage(1);
                  setSelectedBody(null);
                  setMenuBody(null);
                  setMenuParent(null);
                }}
              >
                {system.label}
              </Button>
            ))}
          </div>
          <label className="absolute top-3 right-3 z-10 flex items-center gap-2 rounded-full border border-cyan-200/15 bg-[#070b10]/80 px-2 py-1 text-[11px]">
            <Switch size="sm" checked={showOutposts} onCheckedChange={setShowOutposts} />
            Outposts
          </label>

          {mapLoading ? (
            <div className="flex h-full items-center justify-center text-sm text-cyan-50/60">Plotting the starmap…</div>
          ) : mapError ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-amber-100">{mapError}</div>
          ) : (
            <StarMap
              mode={mapMode}
              bodies={systemMap?.bodies ?? []}
              galaxy={galaxy}
              selectedUuid={selectedBody?.uuid ?? null}
              highlightNames={highlightNames}
              showOutposts={showOutposts}
              playerUuid={
                mapMode === "galaxy"
                  ? (playerFix?.system ?? null)
                  : playerFix?.system === mapMode
                    ? (resolvePlayerBody(systemMap?.bodies ?? [], playerFix)?.uuid ?? null)
                    : null
              }
              playerLabel={playerFix?.label ?? null}
              route={plottedRoute}
              onSelectSystem={(system) => {
                setMapMode(system);
                setMissionLocation(null);
                setMissionPage(1);
                setSelectedBody(null);
                setMenuBody(null);
                setMenuParent(null);
              }}
              onSelectBody={(body) => {
                setSelectedBody(body);
                setMenuParent(null);
                if (body.type === "Moon") setMenuBody(body);
                else setMenuBody(null);
              }}
            />
          )}

          {selectedBody?.type === "Planet" && !menuBody ? (
            <div className="absolute top-12 left-3 z-10 flex items-center gap-2 rounded-full border border-cyan-200/20 bg-[#070b10]/90 px-3 py-1 text-xs">
              <span>{selectedBody.name}</span>
              <Button size="xs" variant="outline" onClick={() => setMenuBody(selectedBody)}>
                Locations
              </Button>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setSelectedBody(null);
                  setMenuParent(null);
                }}
              >
                Clear
              </Button>
            </div>
          ) : null}

          {menuBody ? (
            <BodyLocations
              name={menuBody.name}
              type={menuBody.type}
              system={menuBody.system}
              parent={location?.uuid === menuBody.uuid ? location.parent : null}
              places={(systemMap?.places ?? []).filter(
                (place) =>
                  place.name !== menuBody.name &&
                  place.path.some((part) => part.toLowerCase() === menuBody.name.toLowerCase()),
              )}
              error={selectedBody?.uuid === menuBody.uuid ? locationError : null}
              onClose={() => {
                setMenuBody(null);
                setMenuParent(null);
                setSelectedBody(null);
              }}
              onPick={(place) => {
                const body = bodyFromPlace(place, systemMap?.bodies ?? []);
                setSelectedBody(body);
                if (place.type === "Planet" || place.type === "Moon") {
                  setMenuBody(body);
                  setMenuParent(null);
                } else {
                  setMenuParent(menuBody);
                  setMenuBody(null);
                }
              }}
            />
          ) : selectedBody && selectedBody.type !== "Planet" ? (
            <div className="absolute right-3 bottom-3 left-3 max-h-48 overflow-auto rounded-xl border border-cyan-200/20 bg-[#0b1218]/95 p-3 shadow-lg">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-200/60 uppercase">
                    {location?.type ?? selectedBody.type}
                  </p>
                  <h2 className="text-base font-medium">{selectedBody.name}</h2>
                  <p className="text-xs text-cyan-50/60">
                    {[location?.parent, location?.system].filter(Boolean).join(" · ") || selectedBody.system}
                  </p>
                </div>
                <div className="flex gap-1">
                  {menuParent ? (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setSelectedBody(menuParent);
                        setMenuBody(menuParent);
                        setMenuParent(null);
                      }}
                    >
                      Back
                    </Button>
                  ) : null}
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setSelectedBody(null);
                      setMenuParent(null);
                    }}
                  >
                    Close
                  </Button>
                </div>
              </div>
              {locationError ? <p className="mt-2 text-xs text-amber-100">{locationError}</p> : null}
              {location?.description ? <p className="mt-2 text-xs leading-5 text-cyan-50/75">{location.description}</p> : null}
              {location?.amenities?.length ? (
                <p className="mt-2 text-xs leading-5 text-cyan-50/70">{location.amenities.slice(0, 8).join(" · ")}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <a
                  className="text-xs text-cyan-100 underline-offset-2 hover:underline"
                  href={`https://starcitizen.tools/${encodeURIComponent(selectedBody.name)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Wiki
                </a>
                <a
                  className="text-xs text-cyan-100 underline-offset-2 hover:underline"
                  href="https://verseguide.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  VerseGuide
                </a>
                <a
                  className="text-xs text-cyan-100 underline-offset-2 hover:underline"
                  href="https://uexcorp.space/"
                  target="_blank"
                  rel="noreferrer"
                >
                  UEX
                </a>
              </div>
              {location?.missionCount ? (
                <Button
                  size="xs"
                  className="mt-2"
                  variant="outline"
                  onClick={() => {
                    setPanel("contracts");
                    setMobilePane("tools");
                    setQuery("");
                    setMissionPage(1);
                    setMissionLocation(selectedBody.uuid);
                  }}
                >
                  {location.missionCount} contracts here
                </Button>
              ) : null}
            </div>
          ) : null}
        </section>

        <aside
          className={`flex min-h-0 min-w-0 max-w-full flex-col ${
            !mapOpen || mobilePane === "tools" ? "flex" : "hidden"
          } md:flex`}
        >
          <div className="flex flex-wrap items-center gap-1 border-b border-cyan-200/10 px-3 py-2">
            {(
              [
                ["contracts", "Contracts", Crosshair],
                ["blueprints", "Blueprints", Orbit],
                ["trade", "Trade", Coins],
                ["tools", "Tools", Wrench],
                ["log", "Game.log", FolderOpen],
                ["ship", "Ship", Radio],
              ] as const
            ).map(([id, label, Icon]) => (
              <Button key={id} size="sm" variant={panel === id ? "default" : "ghost"} onClick={() => setPanel(id)}>
                <Icon />
                {label}
              </Button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-auto px-3 py-3">
            {showAccepted ? (
              <AcceptedList
                contracts={activeContracts}
                details={details}
                matchErrors={matchErrors}
                ownedKeys={keys}
                onOpen={(uuid) => void openMissionDetail(uuid)}
                onPick={(contractId, mission) => {
                  setContracts((current) =>
                    current.map((item) =>
                      item.id === contractId ? { ...item, missionUuids: [mission.uuid] } : item,
                    ),
                  );
                }}
                onToggleOwned={toggleOwned}
                onDismiss={(id) =>
                  setContracts((current) => current.filter((contract) => contract.id !== id))
                }
              />
            ) : null}

            {panel === "contracts" && !compact ? (
              <section className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium">Blueprint contracts</h2>
                  <label className="flex items-center gap-2 text-[11px] text-cyan-50/70">
                    <Switch size="sm" checked={showUnreleased} onCheckedChange={setShowUnreleased} />
                    Unreleased
                  </label>
                </div>
                <p className="mb-2 text-xs text-cyan-50/55">
                  {missionLoading
                    ? "Searching…"
                    : `Showing ${visibleMissions.length} of ${missionTotal} blueprint contracts · page ${missionPage} of ${missionLastPage}`}
                </p>
                {missionError ? <p className="text-sm text-amber-100">{missionError}</p> : null}
                {!missionLoading && !missionError && visibleMissions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/60">
                    No blueprint contracts match that search. Try a giver such as Headhunters, or a blueprint name.
                  </p>
                ) : null}
                <ul className="space-y-2">
                  {visibleMissions.map((mission) => (
                    <li key={`${mission.uuid}:${mission.debugName ?? mission.title}`} className="rounded-lg border border-cyan-200/15 bg-white/[0.03] p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button className="min-w-0 flex-1 text-left" onClick={() => void openMissionDetail(mission.uuid)}>
                          <p className="text-sm font-medium">{displayTitle(mission.title)}</p>
                          <p className="text-xs text-cyan-50/60">
                            {[mission.giver, mission.systems.join(", "), mission.rewardScope].filter(Boolean).join(" · ")}
                          </p>
                          {duplicateTitles.has(mission.title) && mission.debugName ? (
                            <p className="text-[11px] text-cyan-50/45">{mission.debugName}</p>
                          ) : null}
                        </button>
                        <Button size="xs" className="shrink-0" onClick={() => pinMission(mission)}>
                          Track
                        </Button>
                      </div>
                      <p className="mt-1 text-xs text-cyan-50/70">
                        {mission.blueprintCount} blueprints
                        {mission.standing ? ` · ${mission.standing}` : ""}
                        {mission.illegal ? " · Illegal" : ""}
                      </p>
                    </li>
                  ))}
                </ul>
                {missionLastPage > 1 ? (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <Button size="xs" variant="outline" disabled={missionPage <= 1} onClick={() => setMissionPage((page) => Math.max(1, page - 1))}>
                      Previous
                    </Button>
                    <Button size="xs" variant="outline" disabled={missionPage >= missionLastPage} onClick={() => setMissionPage((page) => page + 1)}>
                      Next
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}

            {panel === "blueprints" ? (
              <section className="mt-4">
                <h2 className="mb-2 text-sm font-medium">Blueprint catalog</h2>
                <p className="mb-2 text-xs text-cyan-50/55">
                  {blueprintLoading
                    ? "Searching…"
                    : `${blueprints.length} shown · ${blueprintTotal} in the catalog · page ${blueprintPage} of ${blueprintLastPage}`}
                </p>
                {blueprintError ? <p className="text-sm text-amber-100">{blueprintError}</p> : null}
                {!blueprintLoading && !blueprintError && blueprints.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/60">
                    No blueprints match that name.
                  </p>
                ) : null}
                <ul className="space-y-2">
                  {blueprints.map((blueprint) => {
                    const isOwned = keys.includes(normalizeName(blueprint.name));
                    return (
                      <li key={blueprint.uuid} className="flex items-center justify-between gap-2 rounded-lg border border-cyan-200/15 p-2.5">
                        <button className="text-left" onClick={() => void openBlueprintDetail(blueprint.uuid)}>
                          <p className="text-sm">{blueprint.name}</p>
                          <p className="text-xs text-cyan-50/60">
                            {[blueprint.typeLabel, blueprint.craftTimeLabel, `${blueprint.missionCount} contracts`]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </button>
                        <Button size="xs" variant={isOwned ? "default" : "outline"} onClick={() => toggleOwned(blueprint.name)}>
                          {isOwned ? "Owned" : "Need"}
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                {blueprintLastPage > 1 ? (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <Button size="xs" variant="outline" disabled={blueprintPage <= 1} onClick={() => setBlueprintPage((page) => Math.max(1, page - 1))}>
                      Previous
                    </Button>
                    <Button size="xs" variant="outline" disabled={blueprintPage >= blueprintLastPage} onClick={() => setBlueprintPage((page) => page + 1)}>
                      Next
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}

            {panel === "trade" ? <TradePanel onRouteChange={showTradeRoute} /> : null}

            {panel === "tools" ? <ToolsPanel /> : null}

            {panel === "ship" ? (
              <section className="mt-4 space-y-3">
                <h2 className="text-sm font-medium">Ship telemetry</h2>
                <p className="text-sm leading-6 text-cyan-50/70">
                  Optional and read-only. This uses the Telemetry API Roberts Space Industries publishes for companion apps. Lodestar never sends actions to the game, and Game Telemetry Actions should stay off. Turn on Game Telemetry in Options, then Comms, FOIP, VR and Head Tracking, and paste the telemetry passphrase here. Do not paste your RSI account password. This works when Lodestar is running on the same computer as Star Citizen.
                </p>
                <label className="block text-xs text-cyan-50/70">
                  Telemetry passphrase
                  <Input
                    type="password"
                    value={passphrase}
                    onChange={(event) => setPassphrase(event.target.value)}
                    autoComplete="off"
                    className="mt-1 border-cyan-200/20 bg-white/5"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={telemetryBusy || passphrase.length === 0} onClick={() => void connectShip()}>
                    {telemetryBusy ? "Connecting…" : "Connect"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void disconnectShip()}>
                    Disconnect
                  </Button>
                </div>
                <TelemetryReadout snapshot={telemetry} />
              </section>
            ) : null}

            {panel === "log" ? (
              <section className="mt-4 space-y-3">
                <h2 className="text-sm font-medium">Read your session</h2>
                <p className="text-sm leading-6 text-cyan-50/70">
                  Lodestar can read the Game.log Star Citizen already writes. It only reads that file. It does not change game files, and the log stays on your computer. Roberts Space Industries has not approved Game.log readers or overlays, so use this at your own risk.
                </p>
                <div className="rounded-lg border border-cyan-200/15 p-3">
                  <p className="text-sm">{logStatus.label}</p>
                  {logStatus.detail ? <p className="mt-1 text-xs text-cyan-50/60">{logStatus.detail}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void watchLiveFolder()}>
                    Watch LIVE folder
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (window.lodestar) {
                        void window.lodestar.chooseLog().then((result) => {
                          if (!result) return;
                          setLogStatus({
                            mode: "watching",
                            label: "Watching Game.log",
                            detail: result.path,
                          });
                        });
                        return;
                      }
                      document.getElementById("lodestar-log-file")?.click();
                    }}
                  >
                    Open Game.log
                  </Button>
                  <input
                    id="lodestar-log-file"
                    type="file"
                    accept=".log,text/plain"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      void file.text().then((text) => ingestText(text, "log", file.name));
                    }}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (window.lodestar) void window.lodestar.stopWatch();
                      if (watchTimer.current) window.clearInterval(watchTimer.current);
                      watchTimer.current = null;
                      directoryHandle.current = null;
                      watchCursor.current = { ...EMPTY_WATCH };
                      setLogStatus({
                        mode: "idle",
                        label: "No log linked",
                        detail: "Lodestar looks for Game.log and reads it automatically.",
                      });
                    }}
                  >
                    Stop watching
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void ingestText(SAMPLE_GAME_LOG, "sample", "Sample session")}
                  >
                    Load sample session
                  </Button>
                </div>
                <p className="text-xs leading-5 text-cyan-50/55">
                  Lodestar finds Game.log on its own, including installs outside Program Files. Use Watch LIVE folder or Open Game.log only if the file is somewhere else.
                </p>
                {logStatus.mode === "sample" ? (
                  <p className="text-xs text-amber-100">Sample session is pretend log text, matched against the 5.0 contract data.</p>
                ) : null}
              </section>
            ) : null}

            {openMission ? (
              <MissionSheet
                mission={openMission}
                ownedKeys={keys}
                onClose={() => setOpenMission(null)}
                onTrack={() => pinMission(openMission)}
                onToggleOwned={toggleOwned}
                onShowMap={() => {
                  const system = openMission.systems[0]?.toLowerCase();
                  if (system === "stanton" || system === "pyro" || system === "nyx") setMapMode(system);
                  setMapOpen(true);
                  setMobilePane("map");
                }}
              />
            ) : null}

            {openBlueprint ? (
              <div className="mt-4 rounded-xl border border-cyan-200/20 bg-[#0d161d] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-200/60 uppercase">Blueprint</p>
                    <h3 className="text-base font-medium">{openBlueprint.name}</h3>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => setOpenBlueprint(null)}>
                    Close
                  </Button>
                </div>
                <p className="mt-1 text-xs text-cyan-50/65">
                  {[openBlueprint.typeLabel, openBlueprint.craftTimeLabel].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <a className="text-cyan-100 hover:underline" href={toolSearchUrl("cstone", openBlueprint.name)} target="_blank" rel="noreferrer">
                    Find in CStone
                  </a>
                  <a className="text-cyan-100 hover:underline" href={toolSearchUrl("scmdb", openBlueprint.name)} target="_blank" rel="noreferrer">
                    SCMDB
                  </a>
                  <a className="text-cyan-100 hover:underline" href="https://erkul.games/" target="_blank" rel="noreferrer">
                    Erkul
                  </a>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-cyan-50/75">
                  {openBlueprint.ingredients.map((ingredient) => (
                    <li key={ingredient.name}>
                      {ingredient.name}
                      {ingredient.quantityLabel ? ` · ${ingredient.quantityLabel}` : ""}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 space-y-1">
                  {openBlueprint.missions.length === 0 ? (
                    <p className="text-xs text-cyan-50/60">No mission unlock is listed for this blueprint.</p>
                  ) : (
                    openBlueprint.missions.map((mission) => (
                      <button
                        key={`${mission.title}-${mission.debugName ?? mission.webUrl}`}
                        className="block text-left text-xs text-cyan-100 underline-offset-2 hover:underline"
                        onClick={() => {
                          setQuery(mission.title);
                          setPanel("contracts");
                        }}
                      >
                        {displayTitle(mission.title)}
                        {mission.debugName ? ` · ${mission.debugName}` : ""}
                        {mission.chance != null ? ` · pool rolls ${formatChance(mission.chance)}` : ""}
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      </main>
      {pipWindow
        ? createPortal(
            <OverlayHud contracts={contracts} owned={owned} details={details} />,
            pipWindow.document.body,
          )
        : null}
      <p className="border-t border-cyan-200/10 px-3 py-1.5 text-[11px] leading-4 text-cyan-50/45">
        Unofficial and not endorsed by Roberts Space Industries. Lodestar does not inject into the game, change game files, or send game actions.
      </p>
    </div>
  );
}

function AcceptedList({
  contracts,
  details,
  matchErrors,
  ownedKeys,
  onOpen,
  onPick,
  onToggleOwned,
  onDismiss,
}: {
  contracts: AcceptedContract[];
  details: Record<string, MissionDetail[]>;
  matchErrors: Record<string, string>;
  ownedKeys: string[];
  onOpen: (uuid: string) => void;
  onPick: (contractId: string, mission: MissionDetail) => void;
  onToggleOwned: (name: string) => void;
  onDismiss: (id: string) => void;
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">Accepted contracts</h2>
        <span className="font-mono text-[10px] tracking-[0.16em] text-cyan-200/60 uppercase">{contracts.length} active</span>
      </div>
      {contracts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/65">
          No contract is pinned. Accept one in game with Game.log linked, track one from the list, or load the sample session.
        </p>
      ) : (
        <ul className="space-y-3">
          {contracts.map((contract) => {
            const matches = details[contract.id] ?? [];
            const chosen =
              matches.find((mission) => contract.missionUuids.includes(mission.uuid)) ??
              (matches.length === 1 ? matches[0] : null);
            return (
              <li key={contract.id} className="rounded-xl border border-cyan-200/20 bg-cyan-200/[0.04] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium">{displayTitle(contract.title)}</p>
                    <p className="text-[11px] text-cyan-50/55">
                      {contract.source === "sample" ? "Sample session" : contract.source === "log" ? "From Game.log" : "Pinned"}
                    </p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => onDismiss(contract.id)}>
                    Dismiss
                  </Button>
                </div>
                {matchErrors[contract.id] ? <p className="mt-2 text-xs text-amber-100">{matchErrors[contract.id]}</p> : null}
                {!chosen && !matchErrors[contract.id] && matches.length === 0 ? (
                  <p className="mt-2 text-xs text-cyan-50/60">Matching this contract to its blueprint pool…</p>
                ) : null}
                {!chosen && matches.length > 1 ? (
                  <div className="mt-2 space-y-1">
                    <p className="text-xs text-cyan-50/70">Several contracts share this title. Pick the one you accepted.</p>
                    {matches.map((mission) => (
                      <button
                        key={`${mission.uuid}:${mission.debugName ?? mission.title}`}
                        className="block w-full rounded-md border border-cyan-200/15 px-2 py-1 text-left text-xs"
                        onClick={() => onPick(contract.id, mission)}
                      >
                        {[mission.giver, mission.systems.join(", "), mission.debugName].filter(Boolean).join(" · ")}
                      </button>
                    ))}
                  </div>
                ) : null}
                {chosen ? <OddsBlock mission={chosen} ownedKeys={ownedKeys} onToggleOwned={onToggleOwned} onOpen={() => onOpen(chosen.uuid)} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function OddsBlock({
  mission,
  ownedKeys,
  onToggleOwned,
  onOpen,
}: {
  mission: MissionDetail;
  ownedKeys: string[];
  onToggleOwned: (name: string) => void;
  onOpen: () => void;
}) {
  const odds = missionOdds(mission.pools, ownedKeys);
  return (
    <div className="mt-2">
      <button className="text-left text-xs text-cyan-50/70" onClick={onOpen}>
        {[mission.giver, mission.systems.join(", "), mission.missionType].filter(Boolean).join(" · ")}
      </button>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge variant="secondary">Any new {formatChance(odds.anyNewChance)}</Badge>
        <Badge variant="outline">{odds.missingCount} still missing</Badge>
        <Badge variant="outline">Expect {odds.expectedNew.toFixed(2)} new</Badge>
      </div>
      <div className="mt-2 space-y-2">
        {odds.pools.map((pool, index) => (
          <div key={pool.poolUuid}>
            <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">
              Pool {index + 1} · rolls {formatChance(pool.rollChance)}
              {pool.missingCount > 0 ? ` · ${formatChance(pool.rollChance / pool.missingCount)} each missing` : " · pool complete"}
            </p>
            <ul className="mt-1 space-y-0.5">
              {pool.items.map((item) => (
                <li key={item.uuid} className="flex items-center justify-between gap-2 text-xs">
                  <button className={item.owned ? "text-cyan-50/40 line-through" : "text-cyan-50"} onClick={() => onToggleOwned(item.name)}>
                    {item.name}
                  </button>
                  <span className="font-mono text-cyan-100/80">{item.owned ? "Owned" : formatChance(item.chance)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function MissionSheet({
  mission,
  ownedKeys,
  onClose,
  onTrack,
  onToggleOwned,
  onShowMap,
}: {
  mission: MissionDetail;
  ownedKeys: string[];
  onClose: () => void;
  onTrack: () => void;
  onToggleOwned: (name: string) => void;
  onShowMap: () => void;
}) {
  return (
    <div className="mt-4 rounded-xl border border-cyan-200/20 bg-[#0d161d] p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-200/60 uppercase">Contract</p>
          <h3 className="text-base font-medium">{displayTitle(mission.title)}</h3>
        </div>
        <Button size="xs" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="mt-1 text-xs text-cyan-50/65">
        {[mission.giver, mission.standing, mission.legality, mission.timeToCompleteMinutes ? `${mission.timeToCompleteMinutes} min` : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {mission.description ? <p className="mt-2 line-clamp-5 text-xs leading-5 text-cyan-50/75">{mission.description}</p> : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="xs" onClick={onTrack}>
          Track odds
        </Button>
        {mission.locations.length > 0 ? (
          <Button size="xs" variant="outline" onClick={onShowMap}>
            Show on map
          </Button>
        ) : null}
      </div>
      {mission.locations.length > 0 ? (
        <p className="mt-2 text-xs text-cyan-50/60">{mission.locations.slice(0, 6).map((item) => item.name).join(" · ")}</p>
      ) : null}
      <div className="mt-3">
        <OddsBlock mission={mission} ownedKeys={ownedKeys} onToggleOwned={onToggleOwned} onOpen={() => undefined} />
      </div>
      <p className="mt-2 text-[11px] leading-4 text-cyan-50/50">
        Odds use the 5.0 pool roll and equal weight among blueprints you do not own. Click a name to mark it owned.
      </p>
    </div>
  );
}

function isPlaceholderTitle(title: string): boolean {
  return /^\[[^\]]+\]$/.test(title.trim());
}

function bodyFromPlace(place: MapPlace, bodies: MapBody[]): MapBody {
  const existing = bodies.find((body) => body.uuid === place.uuid);
  if (existing) return existing;
  const parent = bodies.find((body) => body.uuid === place.parentUuid);
  return {
    uuid: place.uuid,
    name: place.name,
    type: place.type,
    system: place.system,
    parentUuid: place.parentUuid,
    x: parent?.x ?? 0,
    y: parent?.y ?? 0,
    z: parent?.z ?? 0,
    jump: place.type === "Jump",
  };
}

function copyStyles(target: Window) {
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.href) {
      const link = target.document.createElement("link");
      link.rel = "stylesheet";
      link.href = sheet.href;
      target.document.head.appendChild(link);
    }
    try {
      const css = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join("");
      const style = target.document.createElement("style");
      style.textContent = css;
      target.document.head.appendChild(style);
    } catch {
      // Cross-origin sheets are already linked above when they have an href.
    }
  }
  for (const node of Array.from(document.querySelectorAll("style"))) {
    target.document.head.appendChild(node.cloneNode(true));
  }
}

declare global {
  interface Window {
    showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
    documentPictureInPicture?: {
      requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
    };
    lodestar?: {
      desktop: true;
      watchLog: () => Promise<{ path: string } | null>;
      chooseLog: () => Promise<{ path: string } | null>;
      stopWatch: () => Promise<null>;
      openOverlay: () => Promise<boolean>;
      showMain?: () => Promise<boolean>;
      quitApp?: () => Promise<boolean>;
      syncOverlayWindows?: (
        widgets: { id: string; visible: boolean; minimized: boolean; x: number; y: number; width: number }[],
      ) => Promise<boolean>;
      moveOverlayWindow?: (id: string, x: number, y: number) => Promise<boolean>;
      resizeOverlayWindow?: (id: string, height: number) => Promise<boolean>;
      setOverlayInteractive?: (interactive: boolean) => Promise<boolean>;
      getWatchStatus: () => Promise<{ path: string } | null>;
      getLogSnapshot: () => Promise<{ path: string; text: string } | null>;
      onLogChunk: (
        callback: (chunk: { path: string; text: string; reset: boolean }) => void,
      ) => () => void;
    };
  }
}
