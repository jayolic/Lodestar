import { cacheLife } from "next/cache";
import type {
  BlueprintDetail,
  BlueprintPool,
  BlueprintSummary,
  GalaxySystem,
  GameVersion,
  LocationDetail,
  MapBody,
  MissionDetail,
  MissionLocation,
  MissionSummary,
  StarSystemId,
  SystemMap,
} from "@/lib/types";

const WIKI = "https://api.star-citizen.wiki";
const SYSTEMS: StarSystemId[] = ["stanton", "pyro", "nyx"];

export function isStarSystem(value: string): value is StarSystemId {
  return SYSTEMS.includes(value as StarSystemId);
}

export async function wikiGet(path: string): Promise<unknown> {
  "use cache";
  cacheLife("hours");

  const response = await fetch(`${WIKI}${path}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Lodestar/1.0 (personal Star Citizen overlay)",
    },
  });

  if (!response.ok) {
    throw new Error(`Star Citizen Wiki API returned ${response.status}`);
  }

  return response.json();
}

export async function getGameVersion(): Promise<GameVersion> {
  const payload = asRecord(await wikiGet("/api/game-versions/default"));
  const data = asRecord(payload.data);
  return {
    code: stringOf(data.code) ?? "unknown",
    channel: stringOf(data.channel) ?? "live",
    releasedAt: stringOf(data.released_at),
  };
}

export async function searchMissions(params: {
  query?: string;
  giver?: string;
  system?: string;
  location?: string;
  blueprint?: string;
  page: number;
}): Promise<{ missions: MissionSummary[]; page: number; lastPage: number; total: number }> {
  const search = new URLSearchParams();
  search.set("filter[has_blueprints]", "true");
  search.set("filter[grouped]", "false");
  search.set("page[size]", "25");
  search.set("page[number]", String(params.page));
  search.set("sort", "title");
  if (params.query) search.set("filter[query]", params.query);
  if (params.giver) search.set("filter[mission_giver]", params.giver);
  if (params.system) search.set("filter[star_system]", params.system);
  if (params.location) search.set("filter[location]", params.location);
  if (params.blueprint) search.set("filter[blueprint_name]", params.blueprint);

  const payload = asRecord(await wikiGet(`/api/missions?${search.toString()}`));
  const meta = asRecord(payload.meta);
  const rows = Array.isArray(payload.data) ? payload.data : [];

  return {
    missions: rows.map(shapeMissionSummary),
    page: numberOf(meta.current_page) ?? params.page,
    lastPage: numberOf(meta.last_page) ?? 1,
    total: numberOf(meta.total) ?? rows.length,
  };
}

export async function getMission(uuid: string): Promise<MissionDetail> {
  const payload = asRecord(await wikiGet(`/api/missions/${uuid}`));
  return shapeMissionDetail(asRecord(payload.data));
}

export async function searchBlueprints(params: {
  query?: string;
  type?: string;
  page: number;
}): Promise<{ blueprints: BlueprintSummary[]; page: number; lastPage: number; total: number }> {
  const search = new URLSearchParams();
  search.set("page[size]", "25");
  search.set("page[number]", String(params.page));
  if (params.query) search.set("filter[query]", params.query);
  if (params.type) search.set("filter[output.type]", params.type);

  const payload = asRecord(await wikiGet(`/api/blueprints?${search.toString()}`));
  const meta = asRecord(payload.meta);
  const rows = Array.isArray(payload.data) ? payload.data : [];

  return {
    blueprints: rows.map(shapeBlueprintSummary),
    page: numberOf(meta.current_page) ?? params.page,
    lastPage: numberOf(meta.last_page) ?? 1,
    total: numberOf(meta.total) ?? rows.length,
  };
}

export async function getBlueprint(id: string): Promise<BlueprintDetail> {
  const payload = asRecord(await wikiGet(`/api/blueprints/${id}`));
  const data = asRecord(payload.data);
  const summary = shapeBlueprintSummary(data);
  const ingredients = Array.isArray(data.ingredients) ? data.ingredients : [];
  const missions = Array.isArray(data.unlocking_missions) ? data.unlocking_missions : [];

  return {
    ...summary,
    ingredients: ingredients.map((entry) => {
      const row = asRecord(entry);
      const scu = numberOf(row.quantity_scu);
      const qty = numberOf(row.quantity);
      return {
        name: stringOf(row.name) ?? "Unknown material",
        quantityLabel: scu != null ? `${scu} SCU` : qty != null ? String(qty) : "",
      };
    }),
    missions: missions.map((entry) => {
      const row = asRecord(entry);
      return {
        title: stringOf(row.title) ?? "Untitled contract",
        debugName: stringOf(row.debug_name),
        rewardScope: stringOf(row.reward_scope),
        chance: numberOf(row.chance),
        webUrl: stringOf(row.web_url),
        systems: Array.isArray(row.star_systems)
          ? row.star_systems.filter((system): system is string => typeof system === "string")
          : [],
      };
    }),
    webUrl: stringOf(data.web_url),
  };
}

export async function getSystemMap(system: StarSystemId): Promise<SystemMap> {
  const payload = asRecord(await wikiGet(`/api/locations/positions?filter[system]=${system}`));
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const connections = Array.isArray(payload.connections) ? payload.connections : [];

  const bodies: MapBody[] = [];
  for (const entry of rows) {
    const row = asRecord(entry);
    const name = stringOf(row.name);
    const type = stringOf(row.type) ?? "unknown";
    const uuid = stringOf(row.uuid);
    const x = numberOf(row.x);
    const y = numberOf(row.y);
    const z = numberOf(row.z);
    if (!name || !uuid || x == null || y == null || z == null) continue;
    if (name.includes("UNINITIALIZED") || name.startsWith("jumppoint")) continue;

    const jump = isJumpMarker(name, type);
    const hidden = row.hidden === true;
    if (hidden && !jump) continue;
    if (!jump && !KEEP_TYPES.has(type)) continue;

    bodies.push({
      uuid,
      name,
      type: jump ? "Jump" : type,
      system,
      parentUuid: stringOf(row.parent_uuid),
      x,
      y,
      z,
      jump,
    });
  }

  return {
    system,
    bodies,
    places: [],
    connections: connections.flatMap((entry) => {
      const row = asRecord(entry);
      const entryUuid = stringOf(row.entry_uuid);
      const exitUuid = stringOf(row.exit_uuid);
      if (!entryUuid || !exitUuid) return [];
      return [
        {
          entryUuid,
          exitUuid,
          entrySystem: stringOf(row.entry_system) ?? "",
          exitSystem: stringOf(row.exit_system) ?? "",
          fuelCost: numberOf(row.fuel_cost),
        },
      ];
    }),
  };
}

export async function getGalaxy(): Promise<GalaxySystem[]> {
  const systems = await Promise.all(
    SYSTEMS.map(async (id) => {
      const code = id.toUpperCase();
      const payload = asRecord(await wikiGet(`/api/starsystems/${code}?include=jumppoints`));
      const data = asRecord(payload.data);
      const position = asRecord(data.position);
      const affiliation = Array.isArray(data.affiliation) ? asRecord(data.affiliation[0]) : {};
      const jumps = Array.isArray(data.jumppoints) ? data.jumppoints : [];
      const links = new Set<StarSystemId>();

      for (const jump of jumps) {
        const row = asRecord(jump);
        const exit = asRecord(row.exit);
        const entry = asRecord(row.entry);
        for (const side of [exit, entry]) {
          const api = stringOf(side.system_api_url) ?? "";
          const match = api.match(/starsystems\/([A-Z]+)/i);
          const other = match?.[1]?.toLowerCase();
          if (other && isStarSystem(other) && other !== id) links.add(other);
        }
      }

      // A jump is often listed on only one of the two systems.
      for (const other of SYSTEMS) {
        if (other === id) continue;
        const otherCode = other.toUpperCase();
        const otherPayload = asRecord(await wikiGet(`/api/starsystems/${otherCode}?include=jumppoints`));
        const otherJumps = Array.isArray(asRecord(otherPayload.data).jumppoints)
          ? (asRecord(otherPayload.data).jumppoints as unknown[])
          : [];
        for (const jump of otherJumps) {
          const row = asRecord(jump);
          for (const side of [asRecord(row.exit), asRecord(row.entry)]) {
            const api = stringOf(side.system_api_url) ?? "";
            if (api.toUpperCase().endsWith(`/${id.toUpperCase()}`)) links.add(other);
          }
        }
      }

      return {
        id,
        name: stringOf(data.name) ?? code,
        x: numberOf(position.x) ?? 0,
        y: numberOf(position.y) ?? 0,
        affiliation: stringOf(affiliation.name),
        color: stringOf(affiliation.color),
        links: [...links],
      };
    }),
  );

  return systems;
}

export async function searchLocations(query: string): Promise<
  { uuid: string; name: string; type: string | null; system: string | null }[]
> {
  const search = new URLSearchParams();
  search.set("filter[query]", query);
  search.set("page[size]", "12");
  const payload = asRecord(await wikiGet(`/api/locations?${search.toString()}`));
  const rows = Array.isArray(payload.data) ? payload.data : [];
  return rows.flatMap((entry) => {
    const row = asRecord(entry);
    const uuid = stringOf(row.uuid);
    const name = stringOf(row.name);
    if (!uuid || !name) return [];
    const type = asRecord(row.type);
    return [
      {
        uuid,
        name,
        type: stringOf(type.name) ?? stringOf(row.type_name),
        system: stringOf(row.system),
      },
    ];
  });
}

export async function getLocation(uuid: string): Promise<LocationDetail> {
  const payload = asRecord(await wikiGet(`/api/locations/${uuid}`));
  const data = asRecord(payload.data);
  const type = asRecord(data.type);
  const parent = asRecord(data.parent);
  const amenities = Array.isArray(data.amenities) ? data.amenities : [];

  return {
    uuid: stringOf(data.uuid) ?? uuid,
    name: stringOf(data.name) ?? "Unknown location",
    type: stringOf(type.name) ?? stringOf(data.type_name),
    system: stringOf(data.system),
    parent: stringOf(parent.name),
    description: stringOf(data.description),
    jurisdiction: stringOf(asRecord(data.jurisdiction).name) ?? stringOf(data.jurisdiction),
    missionCount: numberOf(data.mission_count),
    amenities: amenities
      .map((entry) => stringOf(asRecord(entry).display_name) ?? stringOf(asRecord(entry).name))
      .filter((name): name is string => Boolean(name)),
  };
}

const KEEP_TYPES = new Set([
  "Star",
  "Planet",
  "Moon",
  "LandingZone",
  "Manmade",
  "Outpost",
  "Asteroid",
  "Asteroid_ValidQT",
  "NavPoint",
  "PointOfInterest",
  "JumpPoint",
  "Anomaly",
]);

function isJumpMarker(name: string, type: string): boolean {
  if (type === "JumpPoint") return true;
  if (/gateway$/i.test(name)) return true;
  if (/jump point/i.test(name) && !/wreck/i.test(name)) return true;
  return false;
}

function shapeMissionSummary(entry: unknown): MissionSummary {
  const row = asRecord(entry);
  const faction = asRecord(row.faction);
  const blueprints = Array.isArray(row.blueprints) ? row.blueprints : [];
  const systems = Array.isArray(row.star_systems)
    ? row.star_systems.map((value) => String(value))
    : [];

  return {
    uuid: stringOf(row.uuid) ?? "",
    title: stringOf(row.title) ?? "Untitled contract",
    debugName: stringOf(row.debug_name),
    giver: stringOf(row.mission_giver),
    faction: stringOf(faction.name),
    systems,
    legality: stringOf(row.legality_label),
    illegal: row.illegal === true,
    rankIndex: numberOf(row.rank_index),
    standing: stringOf(row.min_standing_name),
    rewardScope: stringOf(row.reward_scope),
    rewardMin: numberOf(row.reward_min),
    rewardMax: numberOf(row.reward_max),
    reputation: numberOf(row.reputation_amount),
    blueprintCount: blueprints.length,
    blueprintNames: blueprints
      .map((item) => stringOf(asRecord(item).name))
      .filter((name): name is string => Boolean(name)),
    released: row.released !== false,
    notForRelease: row.not_for_release === true,
    hiddenInMobiglas: row.hidden_in_mobiglas === true,
    variantCount: numberOf(row.variant_count) ?? 1,
  };
}

function shapeMissionDetail(row: Record<string, unknown>): MissionDetail {
  const summary = shapeMissionSummary(row);
  const pools = Array.isArray(row.blueprints) ? row.blueprints.map(shapePool) : [];
  const locations = flattenLocations(row.starmap_locations);

  return {
    ...summary,
    blueprintCount: pools.reduce((sum, pool) => sum + pool.items.length, 0),
    blueprintNames: pools.flatMap((pool) => pool.items.map((item) => item.name)),
    debugName: stringOf(row.debug_name),
    description: stripMarkup(stringOf(row.description) ?? ""),
    missionType: stringOf(row.mission_type),
    timeToCompleteMinutes: numberOf(row.time_to_complete_minutes),
    onceOnly: row.once_only === true,
    shareable: row.shareable === true,
    pools,
    locations,
    webUrl: stringOf(row.web_url),
  };
}

function shapePool(entry: unknown): BlueprintPool {
  const row = asRecord(entry);
  const items = Array.isArray(row.items) ? row.items : [];
  const chance = numberOf(row.drop_chance);
  const percent = numberOf(row.drop_chance_percent);

  return {
    poolUuid: stringOf(row.pool_uuid) ?? "pool",
    dropChance: chance ?? (percent != null ? percent / 100 : 1),
    dropChancePercent: percent ?? (chance != null ? chance * 100 : 100),
    items: items.flatMap((item) => {
      const blueprint = asRecord(item);
      const name = stringOf(blueprint.name);
      const uuid = stringOf(blueprint.uuid);
      if (!name || !uuid) return [];
      return [
        {
          uuid,
          name,
          blueprintUuid: uuidFromLink(stringOf(blueprint.blueprint_link)),
        },
      ];
    }),
  };
}

function flattenLocations(value: unknown): MissionLocation[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const locations: MissionLocation[] = [];

  for (const group of value) {
    const rows = asRecord(group).locations;
    if (!Array.isArray(rows)) continue;
    for (const entry of rows) {
      const row = asRecord(entry);
      const uuid = stringOf(row.uuid);
      const name = stringOf(row.name);
      if (!uuid || !name || seen.has(uuid)) continue;
      seen.add(uuid);
      locations.push({
        uuid,
        name,
        system: stringOf(row.system),
        type: stringOf(row.type),
      });
    }
  }

  return locations;
}

function shapeBlueprintSummary(entry: unknown): BlueprintSummary {
  const row = asRecord(entry);
  const output = asRecord(row.output);
  return {
    uuid: stringOf(row.uuid) ?? "",
    name: stringOf(row.output_name) ?? stringOf(output.name) ?? "Unknown blueprint",
    type: stringOf(output.type),
    typeLabel: stringOf(output.type_label),
    craftTimeLabel: stringOf(row.craft_time_label),
    ingredientCount: numberOf(row.ingredient_count) ?? 0,
    missionCount: numberOf(row.unlocking_missions_count) ?? 0,
    defaultOwned: row.is_available_by_default === true,
  };
}

function uuidFromLink(link: string | null): string | null {
  if (!link) return null;
  const match = link.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return match ? match[0] : null;
}

function stripMarkup(value: string): string {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/\[[^\]]+\]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function stringOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
