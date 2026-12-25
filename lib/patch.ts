import snapshot from "@/data/alpha-5.0.json";
import { missionPay, withMissionPay } from "@/lib/mission-pay";
import { normalizeName, titlesMatch } from "@/lib/names";
import type {
  BlueprintDetail,
  BlueprintSummary,
  GalaxySystem,
  GameVersion,
  LocationDetail,
  MapBody,
  MapPlace,
  MissionDetail,
  MissionSummary,
  StarSystemId,
  SystemMap,
} from "@/lib/types";

type PatchMission = MissionDetail;
type PatchBlueprint = BlueprintDetail;
type PatchLocation = MapBody & { parentName: string | null };

type PatchSnapshot = {
  version: GameVersion & { dataBuild: string; extractedAt: string | null; source: string };
  missions: PatchMission[];
  blueprints: PatchBlueprint[];
  locations: PatchLocation[];
  places: MapPlace[];
  systems: GalaxySystem[];
};

const data = snapshot as PatchSnapshot;

export function getGameVersion(): GameVersion {
  return {
    code: data.version.code,
    channel: data.version.channel,
    releasedAt: data.version.releasedAt,
  };
}

export function getPatchMeta() {
  return data.version;
}

export function searchMissions(params: {
  query?: string;
  giver?: string;
  system?: string;
  location?: string;
  blueprint?: string;
  includeUnreleased?: boolean;
  page: number;
}): { missions: MissionSummary[]; page: number; lastPage: number; total: number } {
  const locationName = params.location
    ? data.locations.find((location) => location.uuid === params.location)?.name
    : undefined;
  const query = params.query?.trim() ?? "";

  const matched = data.missions.filter((mission) => {
    if (!params.includeUnreleased && (!mission.released || mission.notForRelease)) {
      return false;
    }
    if (/^\[[^\]]+\]$/.test(mission.title.trim())) {
      return false;
    }
    if (params.giver && !includes(mission.giver, params.giver) && !includes(mission.faction, params.giver)) {
      return false;
    }
    if (
      params.system &&
      mission.systems.length > 0 &&
      !mission.systems.some((system) => system.toLowerCase() === params.system?.toLowerCase())
    ) {
      return false;
    }
    if (params.blueprint && !mission.blueprintNames.some((name) => includes(name, params.blueprint))) {
      return false;
    }
    if (locationName && !includes(mission.title, locationName) && !includes(mission.debugName, locationName)) {
      return false;
    }
    if (!query) return true;
    return (
      titlesMatch(mission.title, query) ||
      includes(mission.title, query) ||
      includes(mission.debugName, query) ||
      includes(mission.giver, query) ||
      mission.blueprintNames.some((name) => includes(name, query))
    );
  });

  matched.sort((a, b) => a.title.localeCompare(b.title) || (a.debugName ?? "").localeCompare(b.debugName ?? ""));
  const pageSize = 40;
  const lastPage = Math.max(1, Math.ceil(matched.length / pageSize));
  const page = Math.min(params.page, lastPage);
  const start = (page - 1) * pageSize;

  return {
    missions: matched.slice(start, start + pageSize).map((mission) => {
      const summary = toSummary(mission);
      const pay = missionPay(mission);
      return { ...summary, rewardMin: pay.rewardMin, rewardMax: pay.rewardMax, reputation: pay.reputation ?? summary.reputation };
    }),
    page,
    lastPage,
    total: matched.length,
  };
}

export function getMission(uuid: string): MissionDetail {
  const mission = data.missions.find((entry) => entry.uuid === uuid);
  if (!mission) throw new Error("Contract not found in the 5.0 data");
  return withMissionPay(mission);
}

export function matchMissions(title: string): { exact: boolean; missions: MissionDetail[] } {
  const exact = data.missions.filter((mission) => titlesMatch(mission.title, title));
  if (exact.length > 0) return { exact: true, missions: exact.map(withMissionPay) };
  const loose = data.missions.filter(
    (mission) => includes(mission.title, title) || includes(mission.debugName, title),
  );
  return { exact: false, missions: loose.slice(0, 8).map(withMissionPay) };
}

export function searchBlueprints(params: {
  query?: string;
  type?: string;
  page: number;
}): { blueprints: BlueprintSummary[]; page: number; lastPage: number; total: number } {
  const query = params.query?.trim() ?? "";
  const matched = data.blueprints.filter((blueprint) => {
    if (params.type && blueprint.type !== params.type) return false;
    if (!query) return true;
    return includes(blueprint.name, query) || includes(blueprint.typeLabel, query);
  });
  matched.sort((a, b) => a.name.localeCompare(b.name));
  const pageSize = 40;
  const lastPage = Math.max(1, Math.ceil(matched.length / pageSize));
  const page = Math.min(params.page, lastPage);
  const start = (page - 1) * pageSize;
  return {
    blueprints: matched.slice(start, start + pageSize).map(toBlueprintSummary),
    page,
    lastPage,
    total: matched.length,
  };
}

export function getBlueprint(id: string): BlueprintDetail {
  const blueprint =
    data.blueprints.find((entry) => entry.uuid === id) ??
    data.blueprints.find((entry) => normalizeName(entry.name) === normalizeName(id.replace(/-/g, " ")));
  if (!blueprint) throw new Error("Blueprint not found in the 5.0 data");
  const systemsByDebug = new Map<string, string[]>();
  for (const mission of data.missions) {
    if (mission.debugName) systemsByDebug.set(mission.debugName, mission.systems);
  }
  return {
    ...blueprint,
    missions: blueprint.missions.map((mission) => ({
      ...mission,
      systems: mission.debugName ? (systemsByDebug.get(mission.debugName) ?? []) : [],
    })),
  };
}

export function getSystemMap(system: StarSystemId): SystemMap {
  return {
    system,
    bodies: data.locations
      .filter((location) => location.system === system)
      .map((location) => ({
        uuid: location.uuid,
        name: location.name,
        type: location.type,
        system: location.system,
        parentUuid: location.parentUuid,
        x: location.x,
        y: location.y,
        z: location.z,
        jump: location.jump,
      })),
    places: getPlaces(system),
    connections: [],
  };
}

export function getPlaces(system: StarSystemId): MapPlace[] {
  return data.places.filter((place) => place.system === system);
}

export function locationsOn(system: StarSystemId, bodyName: string): MapPlace[] {
  const needle = bodyName.trim().toLowerCase();
  return getPlaces(system)
    .filter((place) => place.name.toLowerCase() !== needle && place.path.some((part) => part.toLowerCase() === needle))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getGalaxy(): GalaxySystem[] {
  return data.systems;
}

export function searchLocations(query: string) {
  const needle = query.trim().toLowerCase();
  const mapped = data.locations
    .filter((location) => location.name.toLowerCase().includes(needle))
    .map((location) => ({
      uuid: location.uuid,
      name: location.name,
      type: location.type,
      system: location.system,
    }));
  const seen = new Set(mapped.map((location) => location.uuid));
  const extra = data.places
    .filter((place) => !seen.has(place.uuid) && place.name.toLowerCase().includes(needle))
    .map((place) => ({
      uuid: place.uuid,
      name: place.name,
      type: place.type,
      system: place.system,
    }));
  return [...mapped, ...extra].slice(0, 12);
}

export function getLocation(uuid: string): LocationDetail {
  const location = data.locations.find((entry) => entry.uuid === uuid);
  const place = location ? null : data.places.find((entry) => entry.uuid === uuid);
  const found = location ?? place;
  if (!found) throw new Error("Location not found in the 5.0 data");
  return {
    uuid: found.uuid,
    name: found.name,
    type: found.type,
    system: found.system,
    parent: found.parentName,
    description: null,
    jurisdiction: null,
    missionCount: null,
    amenities: [],
  };
}

function toSummary(mission: PatchMission): MissionSummary {
  return {
    uuid: mission.uuid,
    title: mission.title,
    debugName: mission.debugName,
    giver: mission.giver,
    faction: mission.faction,
    systems: mission.systems,
    legality: mission.legality,
    illegal: mission.illegal,
    rankIndex: mission.rankIndex,
    standing: mission.standing,
    rewardScope: mission.rewardScope,
    rewardMin: mission.rewardMin,
    rewardMax: mission.rewardMax,
    reputation: mission.reputation,
    blueprintCount: mission.blueprintCount,
    blueprintNames: mission.blueprintNames,
    released: mission.released,
    notForRelease: mission.notForRelease,
    hiddenInMobiglas: mission.hiddenInMobiglas,
    variantCount: mission.variantCount,
  };
}

function toBlueprintSummary(blueprint: PatchBlueprint): BlueprintSummary {
  return {
    uuid: blueprint.uuid,
    name: blueprint.name,
    type: blueprint.type,
    typeLabel: blueprint.typeLabel,
    craftTimeLabel: blueprint.craftTimeLabel,
    ingredientCount: blueprint.ingredientCount,
    missionCount: blueprint.missionCount,
    defaultOwned: blueprint.defaultOwned,
  };
}

function includes(value: string | null | undefined, query: string | undefined): boolean {
  if (!value || !query) return false;
  return value.toLowerCase().includes(query.toLowerCase());
}
