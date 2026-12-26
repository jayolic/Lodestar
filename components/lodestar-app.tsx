"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Coins,
  Compass,
  Crosshair,
  Gem,
  Hammer,
  Map as MapIcon,
  Orbit,
  PictureInPicture2,
  Radio,
  Recycle,
  Users,
  Gauge,
  Search,
  ShoppingBag,
  Trophy,
  Truck,
  Warehouse,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { LodestarMark } from "@/components/lodestar-mark";
import { useLocale } from "@/components/locale-provider";
import { SettingsPanel } from "@/components/settings-panel";
import { OverlayHud } from "@/components/overlay-hud";
import { BodyLocations } from "@/components/body-locations";
import { StarMap } from "@/components/star-map";
import { HangarAlertHost } from "@/components/hangar-alert";
import { UpdatePrompt } from "@/components/update-prompt";
import { HangarsPanel } from "@/components/hangars-panel";
import { TelemetryReadout } from "@/components/telemetry-readout";
import { CockpitPanel } from "@/components/cockpit-panel";
import { parseCockpitLayout, defaultCockpitLayout, LAYOUT_KEY } from "@/lib/cockpit-layout";
import { readOverlayState, saveOverlayState } from "@/lib/overlay-state";
import { SystemsGlance } from "@/components/systems-glance";
import { MinePanel } from "@/components/mine-panel";
import { SocialPanel } from "@/components/social-panel";
import { LinkedAnchor } from "@/components/linked-tool";
import { ShipViewer } from "@/components/ship-viewer";
import { ToolsPanel } from "@/components/tools-panel";
import { TradePanel, type RankedRoute } from "@/components/trade-panel";
import { listenWidgetVisibility } from "@/components/sync-overlay-windows";
import {
  CraftPanel,
  FindPanel,
  HaulPanel,
  LedgerPanel,
  NavPanel,
  RankPanel,
  TradePlanPanel,
  VersePanel,
} from "@/components/companion-panels";
import { resolveTradeEndpoint, systemId } from "@/lib/trade-map";
import type { StarMapRoute } from "@/components/star-map";
import { usePlayerFix } from "@/components/use-player-fix";
import { applyLogEvents } from "@/lib/contracts";
import { parseGameLog, type LogEvent } from "@/lib/gamelog";
import { applyPartyEvents, EMPTY_PARTY, type PartyRoster } from "@/lib/party";
import { loadParty, saveParty } from "@/lib/party-store";
import { EMPTY_WATCH, readLogAdvance, type LogWatchCursor } from "@/lib/log-watch";
import { resolvePlayerBody } from "@/lib/locate";
import { displayTitle, normalizeName } from "@/lib/names";
import { reputationRequirement } from "@/lib/reputation";
import { formatChance, missionOdds } from "@/lib/odds";
import { SAMPLE_GAME_LOG, SAMPLE_PARTY_LOG } from "@/lib/sample-log";
import {
  DEFAULT_SETTINGS,
  applySettings,
  loadSettings,
  saveSettings,
  type AppSettings,
} from "@/lib/settings";
import { loadState, ownedKeys, saveState, upsertOwned } from "@/lib/storage";
import { toolSearchUrl } from "@/lib/tools";
import { emptyTelemetry, type TelemetrySnapshot } from "@/lib/telemetry-types";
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
  UnlockingMission,
} from "@/lib/types";

type Panel =
  | "map"
  | "contracts"
  | "blueprints"
  | "trade"
  | "craft"
  | "find"
  | "mine"
  | "haul"
  | "ranks"
  | "nav"
  | "verse"
  | "social"
  | "tools"
  | "hangars"
  | "ship"
  | "cockpit"
  | "settings";

const TASKS = [
  ["map", "map", MapIcon],
  ["contracts", "contracts", Crosshair],
  ["blueprints", "blueprints", Orbit],
  ["trade", "trade", Coins],
  ["craft", "craft", Hammer],
  ["find", "find", ShoppingBag],
  ["mine", "mine", Gem],
  ["haul", "haul", Truck],
  ["ranks", "ranks", Trophy],
  ["nav", "nav", Compass],
  ["verse", "verse", Recycle],
  ["social", "social", Users],
  ["tools", "tools", Wrench],
  ["hangars", "hangars", Warehouse],
  ["ship", "ship", Radio],
  ["cockpit", "cockpit", Gauge],
] as const;
type MapMode = "galaxy" | StarSystemId;

const SYSTEMS: { id: MapMode; label: string }[] = [
  { id: "galaxy", label: "Galaxy" },
  { id: "stanton", label: "Stanton" },
  { id: "pyro", label: "Pyro" },
  { id: "nyx", label: "Nyx" },
];

export function LodestarApp() {
  const { t } = useLocale();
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
  const [minimizedWindows, setMinimizedWindows] = useState<{ id: string; title: string }[]>([]);
  const [socialOpened, setSocialOpened] = useState(false);
  if (panel === "social" && !socialOpened) setSocialOpened(true);
  const [deckPanel, setDeckPanel] = useState<Panel>("contracts");
  const [query, setQuery] = useState("");
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [missionTotal, setMissionTotal] = useState(0);
  const [missionPage, setMissionPage] = useState(1);
  const [missionLastPage, setMissionLastPage] = useState(1);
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
  const [party, setParty] = useState<PartyRoster>(EMPTY_PARTY);
  const partyRef = useRef<PartyRoster>(EMPTY_PARTY);
  const applyEventsRef = useRef<(events: LogEvent[], source: AcceptedContract["source"]) => void>(() => {});
  const [showUnreleased, setShowUnreleased] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [details, setDetails] = useState<Record<string, MissionDetail[]>>({});
  const [matchErrors, setMatchErrors] = useState<Record<string, string>>({});

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [logStatus, setLogStatus] = useState<LogStatus>({
    mode: "idle",
    label: "Looking for Game.log",
    detail: "Lodestar reads Game.log automatically when Star Citizen has written it.",
  });
  const readGameLog = useRef(true);
  const [compact, setCompact] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [telemetryOn, setTelemetryOn] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [passphraseSaved, setPassphraseSaved] = useState(false);
  const [replacingPassphrase, setReplacingPassphrase] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [telemetryBusy, setTelemetryBusy] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [locked, setLocked] = useState(false);
  const [clock, setClock] = useState<Date | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const watchTimer = useRef<number | null>(null);
  const watchCursor = useRef<LogWatchCursor>({ ...EMPTY_WATCH });
  const watchBusy = useRef(false);
  const directoryHandle = useRef<FileSystemDirectoryHandle | null>(null);

  const keys = useMemo(() => ownedKeys(owned), [owned]);

  useEffect(() => {
    const desktop = window.lodestar;
    if (!desktop?.listMinimizedWindows) return;
    void desktop.listMinimizedWindows().then((windows) => {
      if (Array.isArray(windows)) setMinimizedWindows(windows);
    });
    return desktop.onMinimizedWindows?.((windows) => {
      if (Array.isArray(windows)) setMinimizedWindows(windows);
    });
  }, []);

  useEffect(() => {
    const saved = loadState();
    setOwned(saved.owned);
    setContracts(saved.contracts);
    const savedParty = loadParty();
    partyRef.current = savedParty;
    setParty(savedParty);
    setShowUnreleased(saved.showUnreleased);
    const stored = loadSettings();
    setSettings(stored);
    readGameLog.current = stored.readGameLog;
    applySettings(stored);
    setLocked(readOverlayState().locked);
    setHydrated(true);
  }, []);

  useEffect(() => {
    const tick = () => setClock(new Date());
    const start = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    readGameLog.current = settings.readGameLog;
  }, [settings.readGameLog]);

  useEffect(() => {
    if (!hydrated) return;
    saveState({ owned, contracts, showUnreleased });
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

  const loadMissions = useCallback(async (text: string, system: MapMode, page: number) => {
    setMissionLoading(true);
    setMissionError(null);
    const params = new URLSearchParams();
    if (text.trim()) params.set("q", text.trim());
    if (system !== "galaxy") params.set("system", system[0].toUpperCase() + system.slice(1));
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
  }, [query, mapMode, panel, showUnreleased]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (panel === "contracts") void loadMissions(query, mapMode, missionPage);
      if (panel === "blueprints") void loadBlueprints(query, blueprintPage);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [panel, query, mapMode, missionPage, blueprintPage, showUnreleased, loadMissions, loadBlueprints]);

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

  useEffect(() => listenWidgetVisibility(), []);

  useEffect(() => {
    const desktop = window.lodestar;
    if (!desktop) return;
    let cancelled = false;
    const stop = desktop.onLogChunk((chunk) => {
      if (!readGameLog.current) return;
      if (chunk.reset) {
        replaceParty(EMPTY_PARTY);
        return;
      }
      const events = parseGameLog(chunk.text);
      if (events.length > 0) applyEventsRef.current(events, "log");
    });
    if (!readGameLog.current) {
      void desktop.stopWatch();
    }
    void desktop.getLogSnapshot().then((snapshot) => {
      if (cancelled || !snapshot || !readGameLog.current) return;
      const events = parseGameLog(snapshot.text);
      replaceParty(EMPTY_PARTY);
      if (events.length > 0) applyEventsRef.current(events, "log");
      setLogStatus({
        mode: "watching",
        label: "Reading Game.log",
        detail: snapshot.path,
      });
    });
    const statusTimer = window.setInterval(() => {
      void desktop.getWatchStatus().then((status) => {
        if (cancelled || !readGameLog.current) return;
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

  function replaceParty(next: PartyRoster) {
    partyRef.current = next;
    setParty(next);
    saveParty(next);
  }

  function applyEvents(events: LogEvent[], source: AcceptedContract["source"]) {
    if (source === "log" && !readGameLog.current) return;
    const partyBefore = partyRef.current;
    replaceParty(applyPartyEvents(partyBefore, events));
    setContracts((current) => applyLogEvents(current, events, source, partyBefore));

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
  applyEventsRef.current = applyEvents;

  async function ingestText(text: string, source: AcceptedContract["source"], label: string) {
    const events = parseGameLog(text);
    replaceParty(EMPTY_PARTY);
    applyEvents(events, source);
    const contractsFound = events.filter((event) => event.type === "contract_accepted").length;
    const blueprintsFound = events.filter((event) => event.type === "blueprint").length;
    setLogStatus({
      mode: source === "sample" ? "sample" : "imported",
      label,
      detail: `${contractsFound} contracts accepted, ${blueprintsFound} blueprints in this read.`,
    });
    setPanel("contracts");
  }

  async function watchLiveFolder() {
    if (!readGameLog.current) return;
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
    if (!readGameLog.current) return;
    const directory = directoryHandle.current;
    if (!directory || watchBusy.current) return;
    watchBusy.current = true;
    try {
      const handle = await directory.getFileHandle("Game.log");
      const file = await handle.getFile();
      const previousHeader = watchCursor.current.header;
      const next = await readLogAdvance(file, watchCursor.current);
      watchCursor.current = next.cursor;
      if (!previousHeader || (next.cursor.header && previousHeader !== next.cursor.header)) {
        replaceParty(EMPTY_PARTY);
      }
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
    setOpenBlueprint(null);
    setOpenMission(payload.mission);
  }

  async function openBlueprintDetail(uuid: string) {
    const response = await fetch(`/api/blueprints/${uuid}`);
    const payload = await response.json();
    if (!response.ok) {
      setBlueprintError(payload.error ?? "Could not open blueprint");
      return;
    }
    setOpenMission(null);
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
          setTelemetry(emptyTelemetry({ error: "Could not reach the telemetry reader." }));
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
        body: JSON.stringify({ passphrase: replacingPassphrase || !passphraseSaved ? passphrase : "" }),
      });
      const payload = (await response.json()) as TelemetrySnapshot & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not connect telemetry");
      window.localStorage.removeItem("lodestar.telemetry.passphrase");
      setPassphrase("");
      setPassphraseSaved(true);
      setReplacingPassphrase(false);
      setTelemetry(payload);
      setTelemetryOn(true);
    } catch (error) {
      setTelemetryOn(false);
      setTelemetry(
        emptyTelemetry({
          error: error instanceof Error ? error.message : "Could not connect telemetry",
        }),
      );
    } finally {
      setTelemetryBusy(false);
    }
  }

  async function disconnectShip() {
    await fetch("/api/telemetry", { method: "DELETE" });
    setTelemetryOn(false);
    setTelemetry(null);
  }

  async function clearPassphrase() {
    await fetch("/api/telemetry", { method: "DELETE" });
    await fetch("/api/telemetry/passphrase", { method: "DELETE" });
    window.localStorage.removeItem("lodestar.telemetry.passphrase");
    setPassphraseSaved(false);
    setReplacingPassphrase(false);
    setPassphrase("");
    setTelemetryOn(false);
    setTelemetry(null);
  }

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      const legacy = window.localStorage.getItem("lodestar.telemetry.passphrase") ?? "";
      if (legacy) {
        await fetch("/api/telemetry/passphrase", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ passphrase: legacy }),
        });
        window.localStorage.removeItem("lodestar.telemetry.passphrase");
      }
      const status = (await fetch("/api/telemetry/passphrase").then((response) => response.json())) as { saved?: boolean };
      if (cancelled || !status.saved) return;
      setPassphraseSaved(true);
      const response = await fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passphrase: "" }),
      });
      const payload = (await response.json()) as TelemetrySnapshot;
      if (cancelled) return;
      setTelemetry(payload);
      setTelemetryOn(response.ok);
    })().catch(() => {
      if (!cancelled) setTelemetry(emptyTelemetry({ error: "Could not connect telemetry" }));
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated]);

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
    const buySystem = systemId(route.buy.system);
    const sellSystem = systemId(route.sell.system);
    if (buySystem && sellSystem && buySystem !== sellSystem) setMapMode("galaxy");
    else if (buySystem) setMapMode(buySystem);
    else if (sellSystem) setMapMode(sellSystem);
  }, []);

  function changeSettings(next: AppSettings) {
    const normalized = { ...next };
    setSettings(normalized);
    saveSettings(normalized);
    applySettings(normalized);
    readGameLog.current = normalized.readGameLog;
    if (!normalized.readGameLog) {
      if (window.lodestar) void window.lodestar.stopWatch();
      if (watchTimer.current) window.clearInterval(watchTimer.current);
      watchTimer.current = null;
      directoryHandle.current = null;
      watchCursor.current = { ...EMPTY_WATCH };
      setLogStatus({
        mode: "idle",
        label: t("logOff"),
        detail: t("logOffDetail"),
      });
      return;
    }
    if (settings.readGameLog) return;
    if (window.lodestar?.resumeWatch) {
      void window.lodestar.resumeWatch().then((result) => {
        setLogStatus(
          result
            ? { mode: "watching", label: t("readingLog"), detail: result.path }
            : { mode: "idle", label: t("lookingForLog"), detail: t("lookingForLogDetail") },
        );
      });
      return;
    }
    setLogStatus({
      mode: "idle",
      label: t("lookingForLog"),
      detail: t("lookingForLogDetail"),
    });
  }

  function chooseMode(id: Panel) {
    setStatusOpen(false);
    setOpenMission(null);
    setOpenBlueprint(null);
    if (id === "map") {
      setPanel("map");
      setMapOpen(true);
      return;
    }
    if (id === "cockpit") {
      if (panel !== "cockpit") setDeckPanel(panel);
      setMapOpen(false);
      setPanel("cockpit");
      return;
    }
    setPanel(id);
    if (!compact) setMapOpen(id !== "settings");
  }

  function toggleLock() {
    const overlay = readOverlayState();
    const next = !overlay.locked;
    saveOverlayState({ ...overlay, locked: next });
    try {
      const layout = parseCockpitLayout(JSON.parse(window.localStorage.getItem(LAYOUT_KEY) || "null") ?? defaultCockpitLayout());
      window.localStorage.setItem(LAYOUT_KEY, JSON.stringify({ ...layout, locked: next }));
    } catch {
      window.localStorage.setItem(LAYOUT_KEY, JSON.stringify({ ...defaultCockpitLayout(), locked: next }));
    }
    window.dispatchEvent(new Event("lodestar-lock"));
    setLocked(next);
  }

  const visibleLogStatus: LogStatus = settings.readGameLog
    ? {
        ...logStatus,
        label:
          logStatus.mode === "watching"
            ? t("readingLog")
            : logStatus.mode === "sample"
              ? t("sampleSession")
              : logStatus.label === "Looking for Game.log" || logStatus.mode === "idle"
                ? logStatus.mode === "idle"
                  ? t("lookingForLog")
                  : logStatus.label
                : logStatus.label,
        detail:
          logStatus.mode === "idle" && (logStatus.detail?.includes("Game.log") ?? false)
            ? t("lookingForLogDetail")
            : logStatus.detail,
      }
    : { mode: "idle", label: t("logOff"), detail: t("logOffDetail") };

  const liveNow = logStatus.mode === "watching" || logStatus.mode === "sample" || telemetryOn;
  const showMapPane = panel !== "cockpit" && (panel === "map" || (mapOpen && !compact));
  const showWorkPane = panel !== "cockpit" && panel !== "map";

  return (
    <div className="lodestar-shell flex h-dvh max-w-full flex-col overflow-hidden text-[#e7eef3]">
      <header className="lodestar-topbar flex flex-wrap items-center gap-3 border-b border-cyan-200/15 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <LodestarMark className="size-6" />
          <h1 className="text-[13px] leading-none font-semibold tracking-[0.2em] uppercase">Lodestar</h1>
        </div>
        <div className="relative min-w-[180px] flex-1 md:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-cyan-100/50" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-8 border-cyan-200/20 bg-white/5 pl-8 text-sm"
            aria-label={t("search")}
          />
        </div>
        <div className="relative ml-auto flex items-center gap-3 text-[11px] tracking-[0.16em] text-cyan-50/80 uppercase">
          <button type="button" className="inline-flex items-center gap-1.5" onClick={() => setStatusOpen((value) => !value)}>
            <span className={`size-1.5 rounded-full ${liveNow ? "bg-emerald-400" : "bg-cyan-100/35"}`} />
            {t("live")}
          </button>
          <button type="button" className={locked ? "text-cyan-50" : "text-cyan-50/70"} onClick={toggleLock}>
            {locked ? t("unlock") : t("lock")}
          </button>
          <button
            type="button"
            className={panel === "settings" ? "text-cyan-50" : "text-cyan-50/70"}
            onClick={() => chooseMode("settings")}
          >
            {t("settings")}
          </button>
          {statusOpen ? (
            <div className="absolute top-[calc(100%+0.5rem)] right-0 z-30 w-72 rounded-sm border border-cyan-200/20 bg-[#071018] p-3 text-left text-xs tracking-normal normal-case shadow-xl">
              <p className="sc-label text-cyan-200/70">{t("status")}</p>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-cyan-50/55">{version ? version.code : bootError ? t("dataOffline") : t("loadingPatch")}</dt>
                  <dd>{t("ownedCount", { count: owned.length })}</dd>
                </div>
                <div>
                  <dt className="text-cyan-50/55">{visibleLogStatus.label}</dt>
                  {visibleLogStatus.detail ? <dd className="text-xs text-cyan-50/60">{visibleLogStatus.detail}</dd> : null}
                </div>
                {playerFix ? <div className="text-amber-100">{t("youAt", { place: playerFix.label })}</div> : null}
              </dl>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => void openOverlay()}>
                  <PictureInPicture2 />
                  {t("overlay")}
                </Button>
                <Button size="sm" variant={compact ? "default" : "outline"} onClick={() => setCompact((value) => !value)}>
                  {compact ? t("fullDeck") : t("compact")}
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-cyan-50/45">{t("overlayHint")}</p>
            </div>
          ) : null}
        </div>
      </header>

      {bootError ? (
        <div className="border-b border-amber-300/30 bg-amber-300/10 px-4 py-2 text-sm text-amber-100">
          {t("dataUnavailable", { error: bootError })}
        </div>
      ) : null}

      <nav className="flex gap-0.5 overflow-x-auto border-b border-cyan-200/10 px-2 py-1" aria-label={t("modes")}>
        {TASKS.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className={`lodestar-mode ${panel === id || (id === "map" && panel === "map") ? "lodestar-mode-on" : ""}`}
            onClick={() => chooseMode(id)}
          >
            <span className="inline-flex items-center gap-1">
              <Icon className="size-3 opacity-70" />
              {t(label)}
            </span>
          </button>
        ))}
      </nav>

      {panel === "cockpit" ? (
        <div className="relative z-0 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-2 py-2 pb-4">
          <CockpitPanel
            embedded
            onLeaveDeck={() => chooseMode(deckPanel === "cockpit" || deckPanel === "map" ? "contracts" : deckPanel)}
            onOpenMode={(mode) => chooseMode(mode)}
          />
        </div>
      ) : (
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden md:flex-row">
        <section
          className={`relative min-h-0 min-w-0 ${showMapPane ? (panel === "map" ? "block h-full flex-1" : "block h-[42vh] shrink-0 md:h-full md:flex-1") : "hidden"}`}
        >
          <div className="absolute top-3 left-3 z-10 flex max-w-[calc(100%-11rem)] flex-wrap gap-1">
            {SYSTEMS.map((system) => (
              <Button
                key={system.id}
                size="xs"
                variant={mapMode === system.id ? "default" : "outline"}
                onClick={() => {
                  setMapMode(system.id);
                  setSelectedBody(null);
                  setMenuBody(null);
                  setMenuParent(null);
                }}
              >
                {t(system.id)}
              </Button>
            ))}
          </div>
          <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setMapOpen(false);
              }}
            >
              <MapIcon />
              {t("hideMap")}
            </Button>
            <label className="flex items-center gap-2 rounded-full border border-cyan-200/15 bg-[#070b10]/80 px-2 py-1 text-[11px]">
              <Switch size="sm" checked={showOutposts} onCheckedChange={setShowOutposts} />
              {t("outposts")}
            </label>
          </div>

          {mapLoading ? (
            <div className="flex h-full items-center justify-center text-sm text-cyan-50/60">{t("plotting")}</div>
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
                {t("locations")}
              </Button>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setSelectedBody(null);
                  setMenuParent(null);
                }}
              >
                {t("clear")}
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
                      {t("back")}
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
                    {t("close")}
                  </Button>
                </div>
              </div>
              {locationError ? <p className="mt-2 text-xs text-amber-100">{locationError}</p> : null}
              {location?.description ? <p className="mt-2 text-xs leading-5 text-cyan-50/75">{location.description}</p> : null}
              {location?.amenities?.length ? (
                <p className="mt-2 text-xs leading-5 text-cyan-50/70">{location.amenities.slice(0, 8).join(" · ")}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-2">
                <LinkedAnchor
                  className="text-xs text-cyan-100 underline-offset-2 hover:underline"
                  href={`https://starcitizen.tools/${encodeURIComponent(selectedBody.name)}`}
                  name={t("wiki")}
                >
                  {t("wiki")}
                </LinkedAnchor>
                <LinkedAnchor className="text-xs text-cyan-100 underline-offset-2 hover:underline" href="https://verseguide.com/" name="VerseGuide">
                  VerseGuide
                </LinkedAnchor>
                <LinkedAnchor className="text-xs text-cyan-100 underline-offset-2 hover:underline" href="https://uexcorp.space/" name="UEX">
                  UEX
                </LinkedAnchor>
              </div>
              {location?.missionCount ? (
                <Button
                  size="xs"
                  className="mt-2"
                  variant="outline"
                  onClick={() => {
                    setPanel("contracts");
                    setQuery("");
                    void fetch(`/api/missions?location=${selectedBody.uuid}`)
                      .then(async (response) => {
                        const payload = await response.json();
                        if (!response.ok) throw new Error(payload.error ?? "Mission search failed");
                        setMissions(payload.missions ?? []);
                        setMissionTotal(payload.total ?? 0);
                      })
                      .catch((error: unknown) => {
                        setMissionError(error instanceof Error ? error.message : "Mission search failed");
                      });
                  }}
                >
                  {t("contractsHere", { count: location.missionCount })}
                </Button>
              ) : null}
            </div>
          ) : null}
        </section>

        <aside
          className={`flex min-h-0 min-w-0 max-w-full flex-1 flex-col ${
            showWorkPane ? "" : "hidden"
          } ${
            showMapPane
              ? "border-t border-cyan-200/10 md:w-[min(34rem,42%)] md:flex-none md:border-t-0 md:border-l"
              : "md:flex-row"
          }`}
        >
          <div
            className={`@container min-h-0 min-w-0 flex-1 px-4 py-4 ${
              panel === "social" ? "flex flex-col overflow-hidden" : "overflow-auto"
            }`}
          >
            <p className="sc-label mb-3 text-cyan-200/60">{panel === "settings" ? t("settings") : panel === "map" ? t("map") : t(panel)}</p>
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

            {panel === "settings" ? (
              <SettingsPanel
                settings={settings}
                logStatus={visibleLogStatus}
                onChange={changeSettings}
                onWatchFolder={() => void watchLiveFolder()}
                onOpenLog={() => {
                  if (window.lodestar) {
                    void window.lodestar.chooseLog().then((result) => {
                      if (!result) return;
                      setLogStatus({
                        mode: "watching",
                        label: t("readingLog"),
                        detail: result.path,
                      });
                    });
                    return;
                  }
                  document.getElementById("lodestar-log-file")?.click();
                }}
                onLoadSample={() => void ingestText(SAMPLE_GAME_LOG, "sample", t("sampleSession"))}
              />
            ) : null}

            {panel === "contracts" && !compact ? (
              <section className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium">{t("blueprintContracts")}</h2>
                  <label className="flex items-center gap-2 text-[11px] text-cyan-50/70">
                    <Switch size="sm" checked={showUnreleased} onCheckedChange={setShowUnreleased} />
                    {t("unreleased")}
                  </label>
                </div>
                <p className="mb-2 text-xs text-cyan-50/55">
                  {missionLoading
                    ? t("searching")
                    : `${t("showingContracts", { shown: visibleMissions.length, total: missionTotal })}${t("pageOf", { page: missionPage, lastPage: missionLastPage })}`}
                </p>
                {missionError ? <p className="text-sm text-amber-100">{missionError}</p> : null}
                {!missionLoading && !missionError && visibleMissions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/60">
                    {t("noContracts")}
                  </p>
                ) : null}
                <ul className="space-y-2">
                  {visibleMissions.map((mission) => (
                    <li key={mission.uuid}>
                      <div
                        className="cursor-pointer rounded-lg border border-cyan-200/15 bg-white/[0.03] p-2.5"
                        onClick={() => void openMissionDetail(mission.uuid)}
                      >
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
                          <Button
                            size="xs"
                            className="shrink-0"
                            onClick={(event) => {
                              event.stopPropagation();
                              pinMission(mission);
                            }}
                          >
                            {t("track")}
                          </Button>
                        </div>
                        <p className="mt-1 text-xs text-cyan-50/70">
                          {t("blueprintCount", { count: mission.blueprintCount })}
                          {mission.illegal ? ` · ${t("illegal")}` : ""}
                          {mission.rewardMin ? ` · ${mission.rewardMin.toLocaleString()} aUEC` : ""}
                        </p>
                        <p className="mt-1 text-xs text-cyan-50/70">{reputationLine(mission, t)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
                {missionLastPage > 1 ? (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={missionPage <= 1}
                      onClick={() => setMissionPage((page) => Math.max(1, page - 1))}
                    >
                      {t("previous")}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={missionPage >= missionLastPage}
                      onClick={() => setMissionPage((page) => page + 1)}
                    >
                      {t("next")}
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}

            {panel === "blueprints" ? (
              <section className="mt-4">
                <h2 className="mb-2 text-sm font-medium">{t("blueprintCatalog")}</h2>
                <p className="mb-2 text-xs text-cyan-50/55">
                  {blueprintLoading
                    ? t("searching")
                    : `${t("catalogCount", { shown: blueprints.length, total: blueprintTotal })}${t("pageOf", { page: blueprintPage, lastPage: blueprintLastPage })}`}
                </p>
                {blueprintError ? <p className="text-sm text-amber-100">{blueprintError}</p> : null}
                {!blueprintLoading && !blueprintError && blueprints.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/60">
                    {t("noBlueprints")}
                  </p>
                ) : null}
                <ul className="space-y-2">
                  {blueprints.map((blueprint) => {
                    const isOwned = keys.includes(normalizeName(blueprint.name));
                    return (
                      <li key={blueprint.uuid}>
                        <div
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-cyan-200/15 p-2.5"
                          onClick={() => void openBlueprintDetail(blueprint.uuid)}
                        >
                          <button className="min-w-0 flex-1 text-left" onClick={() => void openBlueprintDetail(blueprint.uuid)}>
                            <p className="text-sm">{blueprint.name}</p>
                            <p className="text-xs text-cyan-50/60">
                              {[blueprint.typeLabel, blueprint.craftTimeLabel, t("contractsCount", { count: blueprint.missionCount })]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </button>
                          <Button
                            size="xs"
                            variant={isOwned ? "default" : "outline"}
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleOwned(blueprint.name);
                            }}
                          >
                            {isOwned ? t("owned") : t("need")}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {blueprintLastPage > 1 ? (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={blueprintPage <= 1}
                      onClick={() => setBlueprintPage((page) => Math.max(1, page - 1))}
                    >
                      {t("previous")}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={blueprintPage >= blueprintLastPage}
                      onClick={() => setBlueprintPage((page) => page + 1)}
                    >
                      {t("next")}
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}

            {panel === "trade" ? <TradeDeck onRouteChange={showTradeRoute} /> : null}

            {panel === "craft" ? <CraftPanel /> : null}
            {panel === "find" ? <FindPanel /> : null}
            {panel === "mine" ? <MinePanel /> : null}
            {panel === "haul" ? <HaulPanel /> : null}
            {panel === "ranks" ? <RankPanel /> : null}
            {panel === "nav" ? <NavPanel /> : null}
            {panel === "verse" ? <VersePanel /> : null}
            {socialOpened ? (
              <div className={panel === "social" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
                <SocialPanel
                  party={party}
                  contracts={contracts}
                  place={playerFix?.label ?? telemetry?.location ?? null}
                  trackedContract={activeContracts[0]?.title ?? telemetry?.trackedContract ?? null}
                  onSample={() => {
                    void ingestText(SAMPLE_PARTY_LOG, "sample", "Sample party session").then(() => setPanel("social"));
                  }}
                />
              </div>
            ) : null}

            {panel === "tools" ? <ToolsPanel /> : null}

            {panel === "hangars" ? <HangarsPanel /> : null}

            {panel === "ship" ? (
              <section className="mt-4 space-y-3">
                <h2 className="text-sm font-medium">{t("shipTelemetry")}</h2>
                <p className="text-sm leading-6 text-cyan-50/70">
                  {t("shipHelp")}
                </p>
                <p className="rounded-lg border border-amber-200/30 bg-amber-200/10 px-3 py-2 text-sm text-amber-100">
                  {t("passphraseRequired")}
                </p>
                {passphraseSaved && !replacingPassphrase ? (
                  <p className="text-sm text-cyan-50/80">{t("passphraseSaved")}</p>
                ) : (
                  <label className="block text-xs text-cyan-50/70">
                    {t("passphrase")}
                    <Input
                      type="password"
                      value={passphrase}
                      onChange={(event) => setPassphrase(event.target.value)}
                      autoComplete="off"
                      className="mt-1 border-cyan-200/20 bg-white/5"
                    />
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={telemetryBusy || ((!passphraseSaved || replacingPassphrase) && passphrase.length === 0)}
                    onClick={() => void connectShip()}
                  >
                    {telemetryBusy ? t("connecting") : t("connect")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void disconnectShip()}>
                    {t("disconnect")}
                  </Button>
                  {passphraseSaved ? (
                    <Button size="sm" variant="outline" onClick={() => setReplacingPassphrase(true)}>
                      {t("replacePassphrase")}
                    </Button>
                  ) : null}
                  {passphraseSaved ? (
                    <Button size="sm" variant="outline" onClick={() => void clearPassphrase()}>
                      {t("clearPassphrase")}
                    </Button>
                  ) : null}
                </div>
                {telemetry?.vehicle ? (
                  <div className="min-h-[420px]">
                    <ShipViewer
                      key={telemetry.vehicle}
                      vehicle={telemetry.vehicle}
                      manufacturer={telemetry.vehicleManufacturer}
                      role={telemetry.vehicleClass}
                      className={telemetry.vehicleClass}
                      vehicleType={telemetry.vehicleType}
                    />
                  </div>
                ) : null}
                <TelemetryReadout snapshot={telemetry ?? emptyTelemetry()} />
              </section>
            ) : null}


            <input
              id="lodestar-log-file"
              type="file"
              accept=".log,text/plain"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file || !readGameLog.current) return;
                void file.text().then((text) => ingestText(text, "log", file.name));
              }}
            />

          </div>
          {openMission || openBlueprint ? (
            <div
              className={`lodestar-detail flex max-h-[46vh] w-full shrink-0 flex-col overflow-auto border-t border-cyan-200/15 px-4 py-4 md:max-h-none md:border-t-0 ${
                mapOpen ? "md:max-h-[46%]" : "md:w-[26rem]"
              }`}
            >
              <p className="sc-label mb-3 text-cyan-200/60">{t("detailPanel")}</p>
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
                  }}
                />
              ) : null}
              {openBlueprint ? (
                <BlueprintSheet
                  blueprint={openBlueprint}
                  onClose={() => setOpenBlueprint(null)}
                  onOpenMission={(mission) => {
                    setQuery(mission.title);
                    const system = mission.systems?.[0]?.toLowerCase();
                    if (system === "stanton" || system === "pyro" || system === "nyx") setMapMode(system);
                    setPanel("contracts");
                    setOpenBlueprint(null);
                  }}
                />
              ) : null}
            </div>
          ) : null}
        </aside>
        {panel === "contracts" && showMapPane ? (
          <SystemsGlance
            location={telemetry?.location ?? null}
            playerLabel={playerFix?.label ?? null}
            ownedCount={owned.length}
            contractCount={activeContracts.length}
            gameLogLabel={visibleLogStatus.label}
            onOpenHangars={() => chooseMode("hangars")}
            onOpenTrade={() => chooseMode("trade")}
          />
        ) : null}
      </main>
      )}
      {pipWindow
        ? createPortal(
            <OverlayHud contracts={contracts} owned={owned} details={details} />,
            pipWindow.document.body,
          )
        : null}
      {minimizedWindows.length > 0 ? (
        <div className="relative z-20 flex flex-wrap items-center gap-2 border-t border-cyan-200/10 bg-[#071018] px-3 py-1.5 text-xs text-cyan-50">
          <span className="text-cyan-100/70">{t("minimizedWindows")}</span>
          {minimizedWindows.map((item) => (
            <button
              key={item.id}
              type="button"
              className="rounded-sm border border-cyan-200/25 px-2 py-0.5 hover:bg-white/10"
              onClick={() => void window.lodestar?.restoreLodestarWindow?.(item.id)}
            >
              {t("restoreWindow", { name: item.title })}
            </button>
          ))}
        </div>
      ) : null}
      <footer className="relative z-20 flex flex-wrap items-center gap-3 border-t border-cyan-200/10 bg-[#020508] px-3 py-1.5 text-[11px] leading-4 text-cyan-50/55">
        <span className="text-emerald-300">{t("allSystemsNominal")}</span>
        <span className="mx-auto tracking-[0.12em] uppercase">
          {telemetry?.locomotion ?? "Person"} · {playerFix?.label ?? telemetry?.location ?? "No place"} · Telemetry look-only
        </span>
        <span>
          Patch {version?.code ?? "5.0"} · {visibleLogStatus.label}
          {clock ? ` · ${clock.toLocaleTimeString()}` : ""}
        </span>
        <span className="sr-only">{t("footer")}</span>
      </footer>
      <HangarAlertHost />
      <UpdatePrompt />
    </div>
  );
}

const TRADE_TABS = [
  ["routes", "Routes"],
  ["ledger", "Ledger"],
] as const;

function TradeDeck({ onRouteChange }: { onRouteChange: (route: RankedRoute | null) => void }) {
  const [tab, setTab] = useState<(typeof TRADE_TABS)[number][0]>("routes");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Trade sections">
        {TRADE_TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`lodestar-mode ${tab === id ? "lodestar-mode-on" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "routes" ? (
        <>
          <TradePanel onRouteChange={onRouteChange} />
          <TradePlanPanel />
        </>
      ) : (
        <LedgerPanel />
      )}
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
  const { t } = useLocale();
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">{t("acceptedContracts")}</h2>
        <span className="font-mono text-[10px] tracking-[0.16em] text-cyan-200/60 uppercase">{t("activeCount", { count: contracts.length })}</span>
      </div>
      {contracts.length === 0 ? (
        <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/65">
          {t("noPinned")}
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
                      {contract.source === "sample" ? t("sampleSession") : contract.source === "log" ? t("fromLog") : t("pinned")}
                    </p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => onDismiss(contract.id)}>
                    {t("dismiss")}
                  </Button>
                </div>
                {matchErrors[contract.id] ? <p className="mt-2 text-xs text-amber-100">{matchErrors[contract.id]}</p> : null}
                {!chosen && !matchErrors[contract.id] && matches.length === 0 ? (
                  <p className="mt-2 text-xs text-cyan-50/60">{t("matchingPool")}</p>
                ) : null}
                {!chosen && matches.length > 1 ? (
                  <div className="mt-2 space-y-1">
                    <p className="text-xs text-cyan-50/70">{t("severalTitles")}</p>
                    {matches.map((mission) => (
                      <button
                        key={mission.uuid}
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
  const { t } = useLocale();
  const odds = missionOdds(mission.pools, ownedKeys);
  return (
    <div className="mt-2">
      <button className="text-left text-xs text-cyan-50/70" onClick={onOpen}>
        {[mission.giver, mission.systems.join(", "), mission.missionType].filter(Boolean).join(" · ")}
      </button>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge variant="secondary">{t("anyNew", { chance: formatChance(odds.anyNewChance) })}</Badge>
        <Badge variant="outline">{t("stillMissing", { count: odds.missingCount })}</Badge>
        <Badge variant="outline">{t("expectNew", { count: odds.expectedNew.toFixed(2) })}</Badge>
      </div>
      <div className="mt-2 space-y-2">
        {odds.pools.every((pool) => pool.items.length === 0) ? (
          <p className="text-xs text-cyan-50/60">{t("noBlueprintsForContract")}</p>
        ) : null}
        {odds.pools.map((pool, index) => (
          <div key={pool.poolUuid}>
            <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">
              {t("poolRolls", { index: index + 1, chance: formatChance(pool.rollChance) })}
              {pool.missingCount > 0 ? ` · ${t("eachMissing", { chance: formatChance(pool.rollChance / pool.missingCount) })}` : ` · ${t("poolComplete")}`}
            </p>
            <ul className="mt-1 space-y-0.5">
              {pool.items.map((item) => (
                <li key={item.uuid} className="flex items-center justify-between gap-2 text-xs">
                  <button className={item.owned ? "text-cyan-50/40 line-through" : "text-cyan-50"} onClick={() => onToggleOwned(item.name)}>
                    {item.name}
                  </button>
                  <span className="font-mono text-cyan-100/80">{item.owned ? t("owned") : formatChance(item.chance)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function reputationLine(
  mission: { standing: string | null; faction: string | null; giver: string | null },
  t: (key: "reputationRequired" | "reputationNone", vars?: Record<string, string | number>) => string,
) {
  const requirement = reputationRequirement(mission.standing, mission.faction ?? mission.giver);
  if (!requirement) return t("reputationNone");
  return t("reputationRequired", requirement);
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
  const { t } = useLocale();
  return (
    <div className="mb-4 rounded-xl border border-cyan-200/20 bg-[#0d161d] p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-200/60 uppercase">{t("contract")}</p>
          <h3 className="text-base font-medium">{displayTitle(mission.title)}</h3>
        </div>
        <Button size="xs" variant="ghost" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
      <p className="mt-1 text-xs text-cyan-50/65">
        {[
          mission.giver,
          mission.legality,
          mission.rewardMin ? `${mission.rewardMin.toLocaleString()} aUEC` : null,
          mission.timeToCompleteMinutes ? t("minutes", { count: mission.timeToCompleteMinutes }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="mt-1 text-xs text-cyan-50/75">{reputationLine(mission, t)}</p>
      {mission.description ? <p className="mt-2 line-clamp-5 text-xs leading-5 text-cyan-50/75">{mission.description}</p> : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="xs" onClick={onTrack}>
          {t("trackOdds")}
        </Button>
        {mission.locations.length > 0 ? (
          <Button size="xs" variant="outline" onClick={onShowMap}>
            {t("showOnMap")}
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
        {t("oddsHelp")}
      </p>
    </div>
  );
}

function BlueprintSheet({
  blueprint,
  onClose,
  onOpenMission,
}: {
  blueprint: BlueprintDetail;
  onClose: () => void;
  onOpenMission: (mission: UnlockingMission) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="mb-4 rounded-xl border border-cyan-200/20 bg-[#0d161d] p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-200/60 uppercase">{t("blueprint")}</p>
          <h3 className="text-base font-medium">{blueprint.name}</h3>
        </div>
        <Button size="xs" variant="ghost" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
      <p className="mt-1 text-xs text-cyan-50/65">
        {[blueprint.typeLabel, blueprint.craftTimeLabel].filter(Boolean).join(" · ")}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <LinkedAnchor className="text-cyan-100 hover:underline" href={toolSearchUrl("cstone", blueprint.name)} name="CStone">
          {t("findCstone")}
        </LinkedAnchor>
        <LinkedAnchor className="text-cyan-100 hover:underline" href={toolSearchUrl("scmdb", blueprint.name)} name="SCMDB">
          SCMDB
        </LinkedAnchor>
        <LinkedAnchor className="text-cyan-100 hover:underline" href="https://erkul.games/" name="Erkul">
          Erkul
        </LinkedAnchor>
      </div>
      <ul className="mt-2 space-y-1 text-xs text-cyan-50/75">
        {blueprint.ingredients.map((ingredient) => (
          <li key={ingredient.name}>
            {ingredient.name}
            {ingredient.quantityLabel ? ` · ${ingredient.quantityLabel}` : ""}
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-1">
        {blueprint.missions.length === 0 ? (
          <p className="text-xs text-cyan-50/60">{t("noContractsForBlueprint")}</p>
        ) : (
          blueprint.missions.map((mission) => (
            <button
              key={`${mission.title}-${mission.debugName ?? mission.webUrl}`}
              className="block w-full text-left underline-offset-2 hover:underline"
              onClick={() => onOpenMission(mission)}
            >
              <span className="block text-xs text-cyan-100">{displayTitle(mission.title)}</span>
              {(mission.systems?.length ?? 0) > 0 ? (
                <span className="block text-[11px] text-cyan-50/60">{mission.systems?.join(" · ")}</span>
              ) : null}
            </button>
          ))
        )}
      </div>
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
      resumeWatch?: () => Promise<{ path: string } | null>;
      openOverlay: () => Promise<boolean>;
      openExternal?: (url: string) => Promise<boolean>;
      openToolWindow?: (url: string, title?: string) => Promise<boolean>;
      listMinimizedWindows?: () => Promise<{ id: string; title: string }[]>;
      restoreLodestarWindow?: (id: string) => Promise<boolean>;
      toggleOverlayMaximize?: (id: string) => Promise<boolean>;
      onMinimizedWindows?: (callback: (windows: { id: string; title: string }[]) => void) => () => void;
      showMain?: () => Promise<boolean>;
      quitApp?: () => Promise<boolean>;
      checkUpdate?: () => Promise<{
        currentVersion: string;
        latestVersion: string | null;
        updateAvailable: boolean;
        canInstall: boolean;
        message: string;
        httpStatus: number;
        checkedUrl: string;
      }>;
      installUpdate?: () => Promise<{ installed: boolean; message: string }>;
      pressKey?: (key: string) => Promise<{ ok: boolean; error?: string }>;
      syncOverlayWindows?: (
        widgets: { id: string; visible: boolean; minimized: boolean; x: number; y: number; width: number; hotkey?: string }[],
        clickThrough?: boolean,
      ) => Promise<boolean>;
      moveOverlayWindow?: (id: string, x: number, y: number) => Promise<boolean>;
      resizeOverlayWindow?: (id: string, height: number) => Promise<boolean>;
      setOverlayInteractive?: (interactive: boolean) => Promise<boolean>;
      onWidgetVisibility?: (callback: (payload: { id: string; visible: boolean }) => void) => () => void;
      getWatchStatus: () => Promise<{ path: string } | null>;
      getLogSnapshot: () => Promise<{ path: string; text: string } | null>;
      onLogChunk: (
        callback: (chunk: { path: string; text: string; reset: boolean }) => void,
      ) => () => void;
    };
  }
}
