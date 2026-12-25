/**
 * Build a compact Alpha 5.0 snapshot for Lodestar.
 * Source dump: https://github.com/voidput/sc-gamedata-dumps tag 5.0.205.51942
 * Titles missing from the dump are filled from the Star Citizen Wiki when it still knows the contract.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = "5.0.205.51942";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = process.env.SC_DUMP_DIR ?? "/tmp/sc50";
const RAW = "https://raw.githubusercontent.com/voidput/sc-gamedata-dumps/" + BUILD + "/data/";

const FILES = {
  contracts: "game-contracts.json",
  blueprints: "game-blueprints.json",
  starmap: "game-starmap.json",
};

async function loadDump(name) {
  const local = join(CACHE, name === "contracts" ? "contracts.json" : name === "blueprints" ? "blueprints.json" : "starmap.json");
  try {
    return JSON.parse(await readFile(local, "utf8"));
  } catch {
    const response = await fetch(RAW + FILES[name], { headers: { "User-Agent": "Lodestar/1.0" } });
    if (!response.ok) throw new Error(`Could not download ${FILES[name]}: ${response.status}`);
    return response.json();
  }
}

function systemFromText(...parts) {
  const text = parts.filter(Boolean).join(" ");
  const found = [];
  if (/(^|[^a-z])stanton([^a-z]|$)/i.test(text)) found.push("Stanton");
  if (/(^|[^a-z])pyro([^a-z]|$)/i.test(text)) found.push("Pyro");
  if (/(^|[^a-z])nyx([^a-z]|$)/i.test(text)) found.push("Nyx");
  return found;
}

function rankLabel(standing) {
  const raw = standing?.minStanding;
  if (typeof raw !== "string") return null;
  const match = raw.match(/Rank(\d+)/i);
  return match ? `Rank ${match[1]}` : null;
}

function reputationGroup(contract, contracts) {
  if (typeof contract.contractor === "string" && contract.contractor.trim()) return contract.contractor;
  const faction = contract.standing?.faction;
  if (typeof faction !== "string" || !faction) return null;
  const named = contracts.find((item) => item.standing?.faction === faction && typeof item.contractor === "string" && item.contractor.trim());
  return named?.contractor ?? null;
}

function craftLabel(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return `${minutes} min`;
}

function collectResources(node, into) {
  if (!node || typeof node !== "object") return;
  if (node.kind === "resource" && typeof node.resource === "string") {
    const prev = into.get(node.resource) ?? 0;
    into.set(node.resource, prev + (Number(node.scu) || 0));
  }
  for (const option of node.options ?? []) collectResources(option, into);
  for (const cost of node.costs ?? []) collectResources(cost, into);
}

async function wikiTitle(debugName) {
  const url = new URL("https://api.star-citizen.wiki/api/missions");
  url.searchParams.set("filter[query]", debugName);
  url.searchParams.set("page[size]", "5");
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "Lodestar/1.0" },
  });
  if (!response.ok) return null;
  const payload = await response.json();
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const hit = rows.find((row) => row.debug_name === debugName && usableTitle(row.title));
  return hit?.title?.trim() ?? null;
}

function usableTitle(title) {
  if (typeof title !== "string") return false;
  const trimmed = title.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("~") || /^\[.+\]$/.test(trimmed) || trimmed.includes("Contractor|")) return false;
  return true;
}

function readableFallback(debugName) {
  return debugName.replace(/_/g, " ");
}

const [contractsDump, blueprintsDump, starmapDump] = await Promise.all([
  loadDump("contracts"),
  loadDump("blueprints"),
  loadDump("starmap"),
]);

const contractsByDebug = new Map(contractsDump.contracts.map((contract) => [contract.debugName, contract]));
const blueprintByRecord = new Map();
for (const blueprint of blueprintsDump.blueprints) {
  const key = String(blueprint.recordName ?? "").split(".").pop();
  if (key) blueprintByRecord.set(key, blueprint);
}
const poolsByName = new Map(blueprintsDump.rewardPools.map((pool) => [pool.name, pool]));

const missing = [];
for (const mission of blueprintsDump.missions) {
  const contract = contractsByDebug.get(mission.contract);
  if (!contract || contract.notForRelease) continue;
  if (!usableTitle(contract.title)) missing.push(mission.contract);
}

const resolvedTitles = {};
for (const debugName of missing) {
  resolvedTitles[debugName] = (await wikiTitle(debugName)) ?? readableFallback(debugName);
}

function poolItems(poolName) {
  const pool = poolsByName.get(poolName);
  if (!pool) return [];
  return pool.blueprints.flatMap((entry) => {
    const blueprint = blueprintByRecord.get(entry.blueprint);
    const name = blueprint?.displayName || blueprint?.name;
    if (!blueprint || !name) return [];
    return [{ uuid: blueprint.id, name, blueprintUuid: blueprint.id }];
  });
}

const missions = [];
for (const mission of blueprintsDump.missions) {
  const contract = contractsByDebug.get(mission.contract);
  if (!contract) continue;
  const rawTitle = usableTitle(contract.title)
    ? contract.title
    : resolvedTitles[mission.contract] || readableFallback(mission.contract);
  const title = rawTitle.replace(/\s+/g, " ").trim();
  const pools = (mission.rewards ?? []).map((reward) => {
    const chance = typeof reward.chance === "number" ? reward.chance : 1;
    return {
      poolUuid: reward.pool,
      dropChance: chance,
      dropChancePercent: Math.round(chance * 1000) / 10,
      items: poolItems(reward.pool),
    };
  });
  const blueprintNames = [...new Set(pools.flatMap((pool) => pool.items.map((item) => item.name)))];
  const systems = systemFromText(mission.contract, mission.generator, title);
  const reputation = Array.isArray(contract.results?.reputation)
    ? contract.results.reputation.reduce((sum, row) => sum + (Number(row.amount) || 0), 0)
    : null;

  missions.push({
    uuid: contract.id,
    title,
    debugName: mission.contract,
    giver: reputationGroup(contract, contractsDump.contracts),
    faction: reputationGroup(contract, contractsDump.contracts),
    systems,
    legality: contract.illegal ? "Illegal" : "Legal",
    illegal: contract.illegal === true,
    rankIndex: null,
    standing: rankLabel(contract.standing),
    rewardScope: typeof contract.missionType === "string" ? contract.missionType.replace(/^missiontype\./, "") : null,
    rewardMin: null,
    rewardMax: null,
    reputation,
    blueprintCount: blueprintNames.length,
    blueprintNames,
    released: contract.notForRelease !== true,
    notForRelease: contract.notForRelease === true,
    hiddenInMobiglas: contract.availability?.hideInMobiGlas === true,
    variantCount: 1,
    description: "",
    missionType: typeof contract.missionType === "string" ? contract.missionType.replace(/^missiontype\./, "") : null,
    timeToCompleteMinutes: typeof contract.timeToComplete === "number" ? contract.timeToComplete : null,
    onceOnly: contract.availability?.onceOnly === true,
    shareable: contract.canBeShared === true,
    pools,
    locations: [],
    webUrl: null,
  });
}

const unlocking = new Map();
for (const mission of missions) {
  if (mission.notForRelease) continue;
  for (const pool of mission.pools) {
    for (const item of pool.items) {
      const list = unlocking.get(item.uuid) ?? [];
      list.push({
        title: mission.title,
        debugName: mission.debugName,
        rewardScope: mission.rewardScope,
        chance: pool.dropChance,
        webUrl: null,
      });
      unlocking.set(item.uuid, list);
    }
  }
}

const blueprints = blueprintsDump.blueprints.map((blueprint) => {
  const resources = new Map();
  for (const tier of blueprint.tiers ?? []) collectResources(tier, resources);
  const ingredients = [...resources.entries()].map(([name, scu]) => ({
    name,
    quantityLabel: scu > 0 ? `${Number(scu.toFixed(2))} SCU` : "",
  }));
  const missionsFor = unlocking.get(blueprint.id) ?? [];
  return {
    uuid: blueprint.id,
    name: blueprint.displayName || blueprint.name || "Unknown blueprint",
    type: blueprint.category ?? null,
    typeLabel: blueprint.category ?? null,
    craftTimeLabel: craftLabel(blueprint.tiers?.[0]?.craftTimeSeconds),
    ingredientCount: ingredients.length,
    missionCount: missionsFor.length,
    defaultOwned: false,
    ingredients,
    missions: missionsFor,
    webUrl: null,
  };
});

const recordToId = new Map(starmapDump.locations.map((location) => [location.recordName, location.id]));
const keep = new Set([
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

const locations = starmapDump.locations.flatMap((location) => {
  const named = String(location.displayName || location.name || "").toLowerCase();
  const system = String(location.system ?? (location.type === "Star" ? named : "")).toLowerCase();
  if (system !== "stanton" && system !== "pyro" && system !== "nyx") return [];
  const name = location.displayName || location.name;
  const type = location.type ?? "unknown";
  const jump = type === "JumpPoint" || /jump point/i.test(name ?? "");
  if (!name || (!jump && !keep.has(type))) return [];
  if (/wreck/i.test(name) && jump) return [];
  const position = location.position ?? {};
  if (![position.x, position.y, position.z].every((value) => typeof value === "number")) return [];
  return [
    {
      uuid: location.id,
      name,
      type: jump ? "Jump" : type,
      system,
      parentUuid: location.parent ? recordToId.get(location.parent) ?? null : null,
      parentName: Array.isArray(location.path) ? location.path.at(-1) ?? null : null,
      x: position.x,
      y: position.y,
      z: position.z,
      jump,
    },
  ];
});

const systems = starmapDump.systems.map((system) => {
  const id = String(system.name ?? "").toLowerCase();
  const links = ["stanton", "pyro", "nyx"].filter((other) => other !== id);
  return {
    id,
    name: system.name,
    x: system.galacticPosition?.x ?? 0,
    y: system.galacticPosition?.y ?? 0,
    affiliation: null,
    color: id === "pyro" ? "#e08a4f" : id === "nyx" ? "#b7a0e0" : "#7ec8e3",
    links,
  };
});

const snapshot = {
  version: {
    code: "5.0.0-LIVE",
    channel: "live",
    releasedAt: "2026-12-18T00:00:00.000Z",
    dataBuild: BUILD,
    extractedAt: blueprintsDump._extracted ?? null,
    source: "Star Citizen 5.0 game files",
  },
  missions,
  blueprints,
  locations,
  systems,
};

await mkdir(join(ROOT, "data"), { recursive: true });
const out = join(ROOT, "data", "alpha-5.0.json");
await writeFile(out, JSON.stringify(snapshot));
console.log(
  `Wrote ${missions.length} contracts, ${blueprints.length} blueprints, ${locations.length} map bodies to data/alpha-5.0.json`,
);
console.log(`Resolved ${missing.length} titles that the dump left blank.`);
