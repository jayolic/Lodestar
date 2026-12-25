#!/usr/bin/env node
/**
 * Snapshot public Star Citizen reference data Lodestar uses offline.
 * Sources: api.star-citizen.wiki, api.uexcorp.uk, and published Wikelo trade lists.
 */
import { writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const WIKI = "https://api.star-citizen.wiki";
const UEX = "https://api.uexcorp.uk/2.0";
const UA = "Lodestar/1.0 (personal Star Citizen overlay)";

const SIGNATURES = {
  Quantainium: { signature: 3170, maxCluster: 2 },
  Stileron: { signature: 3185, maxCluster: 2 },
  Savrilium: { signature: 3200, maxCluster: 2 },
  Ouratite: { signature: 3370, maxCluster: 3 },
  Riccite: { signature: 3385, maxCluster: 3 },
  Lindinium: { signature: 3400, maxCluster: 3 },
  Beryl: { signature: 3540, maxCluster: 4 },
  Taranite: { signature: 3555, maxCluster: 4 },
  Borase: { signature: 3570, maxCluster: 4 },
  Gold: { signature: 3585, maxCluster: 4 },
  Bexalite: { signature: 3600, maxCluster: 4 },
  Laranite: { signature: 3825, maxCluster: 5 },
  Aslarite: { signature: 3840, maxCluster: 5 },
  Titanium: { signature: 3855, maxCluster: 5 },
  Tungsten: { signature: 3870, maxCluster: 5 },
  Agricium: { signature: 3885, maxCluster: 5 },
  Torite: { signature: 3900, maxCluster: 5 },
  Hephaestanite: { signature: 4180, maxCluster: 6 },
  Tin: { signature: 4195, maxCluster: 6 },
  Quartz: { signature: 4210, maxCluster: 6 },
  Corundum: { signature: 4225, maxCluster: 6 },
  Copper: { signature: 4240, maxCluster: 6 },
  Silicon: { signature: 4255, maxCluster: 6 },
  Iron: { signature: 4270, maxCluster: 6 },
  Aluminum: { signature: 4285, maxCluster: 6 },
  Ice: { signature: 4300, maxCluster: 6 },
  "Raw Ice": { signature: 4300, maxCluster: 6 },
};

const ORE_SLUGS = [
  "quantainium-raw",
  "stileron",
  "savrilium",
  "ouratite-raw",
  "raw-ouratite",
  "riccite",
  "lindinium",
  "beryl-raw",
  "taranite-raw",
  "borase",
  "gold-ore",
  "bexalite-raw",
  "laranite-raw",
  "aslarite-raw",
  "titanium-ore",
  "tungsten-ore",
  "agricium-ore",
  "torite",
  "hephaestanite-r",
  "tin-ore",
  "quartz-raw",
  "corundum-raw",
  "copper-ore",
  "silicon-raw",
  "raw-silicon",
  "iron-ore",
  "aluminum-ore",
  "raw-ice",
  "aphorite",
  "hadanite",
  "dolivine",
  "janalite",
  "feynmaline",
  "glacosite",
  "beradom",
  "carinite",
  "jaclium",
  "saldynium",
  "sadaryx",
];

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": UA } });
  if (!response.ok) throw new Error(`${url} -> ${response.status}`);
  return response.json();
}

function oreKey(name) {
  return String(name ?? "")
    .replace(/\s*\((Raw|Ore|R)\)\s*$/i, "")
    .replace(/^Raw\s+/i, "")
    .trim();
}

function compactLocation(location) {
  const resource = Array.isArray(location.resources) ? location.resources[0] : null;
  const material = Array.isArray(resource?.materials)
    ? resource.materials.find((item) => item.is_current) ?? resource.materials[0]
    : null;
  return {
    name: location.display_name || location.name,
    system: String(location.system ?? "").replace(/ System$/, ""),
    type: location.type ?? null,
    parent: location.parent_name ?? null,
    spawnPercent: location.relative_probability_percent ?? location.group_probability_percent ?? null,
    qualityMin: location.quality_min ?? material?.quality_min ?? null,
    qualityMax: location.quality_max ?? material?.quality_max ?? null,
    resistance: material?.resistance ?? null,
    instability: material?.instability ?? null,
    clusterMin: resource?.clustering?.min_size ?? null,
    clusterMax: resource?.clustering?.max_size ?? null,
  };
}

async function fetchCommodity(slug) {
  try {
    const payload = await getJson(`${WIKI}/api/commodities/${slug}`);
    return payload.data ?? payload;
  } catch {
    return null;
  }
}

async function wikiPages(pathname, size = 200) {
  const rows = [];
  let page = 1;
  let last = 1;
  while (page <= last && page <= 20) {
    const payload = await getJson(`${WIKI}${pathname}${pathname.includes("?") ? "&" : "?"}page[size]=${size}&page[number]=${page}`);
    rows.push(...(payload.data ?? []));
    last = payload.meta?.last_page ?? 1;
    page += 1;
  }
  return rows;
}

function parseWikelo(markdown) {
  const trades = [];
  const blocks = markdown.split(/\n### /).slice(1);
  for (const block of blocks) {
    const lines = block.split(/\n/);
    const reward = lines[0]?.trim();
    if (!reward) continue;
    const contractLine = lines.find((line) => line.startsWith("Contract:"));
    const contract = contractLine?.replace(/^Contract:\s*[“"]?/, "").replace(/[”"]\s*$/, "").trim() ?? reward;
    const ingredients = [];
    for (const line of lines) {
      const match = line.match(/^- (\d+)× (.+)$/);
      if (match) ingredients.push({ name: match[2].trim(), quantity: Number(match[1]) });
    }
    if (ingredients.length === 0) continue;
    const notes = lines
      .filter((line) => line && !line.startsWith("Contract:") && !line.startsWith("- ") && !line.startsWith("###") && !/^(Ships|Weapons|Armor|Ground vehicles|Favors)/.test(line))
      .join(" ")
      .trim();
    trades.push({ reward, contract, ingredients, notes: notes || null });
  }
  return trades;
}

async function main() {
  const ores = [];
  const seen = new Set();
  for (const slug of ORE_SLUGS) {
    const commodity = await fetchCommodity(slug);
    if (!commodity?.name) {
      console.warn("missing commodity", slug);
      continue;
    }
    const name = oreKey(commodity.name);
    if (seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const signature = SIGNATURES[name] ?? SIGNATURES[commodity.name] ?? null;
    const locations = (commodity.locations ?? []).map(compactLocation);
    ores.push({
      name,
      wikiName: commodity.name,
      slug: commodity.slug ?? slug,
      kind: commodity.has_fps_mineables ? "hand" : commodity.has_ground_vehicle_mineables ? "roc" : "ship",
      signature: signature?.signature ?? null,
      maxCluster: signature?.maxCluster ?? locations[0]?.clusterMax ?? null,
      systems: (commodity.systems ?? []).map((system) => String(system).replace(/ System$/, "")),
      locations,
    });
    console.log("ore", name, locations.length);
  }

  const snapshot = JSON.parse(readFileSync(path.join(root, "data/alpha-5.0.json"), "utf8"));
  const bodies = [];
  for (const location of snapshot.locations) {
    if (!["Planet", "Moon", "Star"].includes(location.type) && location.type !== "AsteroidBelt") {
      // keep planets and moons; skip stations
    }
    if (location.type !== "Planet" && location.type !== "Moon") continue;
    try {
      const payload = await getJson(`${WIKI}/api/locations/${location.uuid}`);
      const data = payload.data ?? payload;
      bodies.push({
        uuid: location.uuid,
        name: location.name,
        system: location.system,
        type: location.type,
        x: location.x,
        y: location.y,
        z: location.z,
        radiusM: typeof data.size === "number" ? data.size : null,
      });
    } catch {
      bodies.push({
        uuid: location.uuid,
        name: location.name,
        system: location.system,
        type: location.type,
        x: location.x,
        y: location.y,
        z: location.z,
        radiusM: null,
      });
    }
  }

  const missions = await wikiPages("/api/missions");
  const pay = {};
  for (const mission of missions) {
    const key = mission.debug_name || mission.title;
    if (!key) continue;
    pay[key] = {
      title: mission.title ?? null,
      debugName: mission.debug_name ?? null,
      rewardMin: mission.reward_min ?? null,
      rewardMax: mission.reward_max ?? null,
      timeMinutes: mission.time_to_complete_minutes ?? null,
      reputation: mission.reputation_amount ?? mission.reputation_gained ?? null,
      standing: mission.min_standing_name ?? mission.min_standing?.name ?? null,
      faction: mission.faction?.name ?? mission.faction ?? null,
    };
  }

  const vehicles = (await getJson(`${UEX}/vehicles`)).data ?? [];
  const grids = vehicles
    .filter((vehicle) => vehicle?.name)
    .map((vehicle) => ({
      name: vehicle.name_full || vehicle.name,
      shortName: vehicle.name,
      scu: vehicle.scu ?? null,
      containerSizes: String(vehicle.container_sizes ?? "")
        .split(",")
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value) && value > 0),
      cargo: vehicle.is_cargo === 1,
      loadingDock: vehicle.is_loading_dock === 1,
    }));

  const methods = (await getJson(`${UEX}/refineries_methods`)).data ?? [];

  const wikeloSource = readFileSync("/tmp/wikelo-trades.md", "utf8");
  const wikelo = parseWikelo(wikeloSource);

  const mining = {
    source: "Star Citizen Wiki commodity locations, plus the published ship-mining signature table used by Motherlode and other 5.0 mining tools",
    extractedAt: new Date().toISOString(),
    signatures: SIGNATURES,
    rocSignature: 4000,
    handSignature: 3000,
    ores,
    lasers: [
      { name: "Arbor MH1", ship: "Prospector / Golem", power: "medium", note: "Stock laser. Fine for common and uncommon rocks." },
      { name: "Hofstede-S1", ship: "Prospector / Golem", power: "high", note: "More power for resistant rocks such as Quantainium." },
      { name: "Klein-S1", ship: "Prospector / Golem", power: "high", note: "High power, narrower window. Use when the rock is hard to crack." },
      { name: "Helix I", ship: "MOLE", power: "medium", note: "MOLE laser. Pair heads on resistant rocks." },
      { name: "Helix II", ship: "MOLE", power: "high", note: "Stronger MOLE head for Quantainium and other hard rocks." },
      { name: " Lancet MH1", ship: "Prospector / Golem", power: "low", note: "Gentle laser for unstable rocks." },
    ],
    modules: [
      { name: "Surge", effect: "More laser power" },
      { name: "Rieger C3", effect: "Larger optimal window" },
      { name: "Brandt", effect: "Lower instability" },
      { name: "Stampede", effect: "Faster charge, more instability" },
      { name: "Lifeline", effect: "Slower overcharge" },
      { name: "FLTR-XL", effect: "Filters inert material" },
    ],
    gadgets: [
      { name: "Optimum", effect: "Larger optimal window" },
      { name: "Okunis", effect: "Lower resistance" },
      { name: "Bexalite gadget", effect: "Lower instability" },
    ],
    refineryMethods: methods.map((method) => ({
      name: method.name,
      code: method.code,
      yield: method.rating_yield,
      cost: method.rating_cost,
      speed: method.rating_speed,
    })),
  };

  writeFileSync(path.join(root, "data/mining-5.0.json"), JSON.stringify(mining));
  writeFileSync(
    path.join(root, "data/bodies-5.0.json"),
    JSON.stringify({ source: "Star Citizen Wiki location size, metres", bodies }),
  );
  writeFileSync(
    path.join(root, "data/mission-pay-5.0.json"),
    JSON.stringify({ source: "Star Citizen Wiki mission rewards", extractedAt: new Date().toISOString(), missions: pay }),
  );
  writeFileSync(
    path.join(root, "data/ship-grids-5.0.json"),
    JSON.stringify({ source: "UEX vehicles container_sizes and SCU", ships: grids }),
  );
  writeFileSync(
    path.join(root, "data/wikelo-5.0.json"),
    JSON.stringify({
      source: "Published Alpha 5.0 Wikelo trade lists, December 2026",
      trades: wikelo,
    }),
  );
  writeFileSync(
    path.join(root, "data/contested-zones.json"),
    JSON.stringify({
      source: "Star Citizen Wiki contested zone guide",
      zones: [
        {
          name: "Checkmate",
          system: "Pyro",
          boards: "Boards 1, 2, and 3",
          route: [
            "Enter from the east or north access.",
            "Print blue security keycards in the west printers.",
            "Board 1 is behind a fuse door and the red supervisor door, in the north wing.",
            "Boards 2 and 3 are in the contested hangar. Reach them with the red door then a blue door, or with two blue doors from the south.",
            "Leave by the freight elevator or the hangar extraction.",
          ],
        },
        {
          name: "Orbituary",
          system: "Pyro",
          boards: "Boards 4 and 7",
          route: [
            "Board 4 is behind a fuse door, the red door, and a second fuse door.",
            "Board 7 is in the hangar, behind a fuse door, the red door, another fuse door, and two blue doors.",
            "Blue keycards can be printed on site, behind the red door.",
          ],
        },
        {
          name: "Ruin Station",
          system: "Pyro",
          boards: "Boards 5 and 6",
          route: [
            "Ghost Arena is the hub for The Crypt, Wasteland, Last Resort, and The Vault.",
            "The Crypt holds the keycard for board 5.",
            "The Vault door opens on a 20-minute cycle and stays open for one minute.",
            "Board 6 is in the vault, in the second room after the vault door.",
            "Board 5 is behind the Crypt-card door in that same second room.",
          ],
        },
      ],
      keycards: [
        { name: "Fuse", where: "Electrical boxes, salvage, some outposts", opens: "Fuse doors" },
        { name: "Red supervisor card", where: "PYAM-SUPVISR-3-4 and PYAM-SUPVISR-3-5", opens: "Red doors at Checkmate and Orbituary" },
        { name: "Blue security card", where: "Printers at Checkmate and Orbituary", opens: "Blue doors" },
        { name: "Crypt card", where: "Ruin Station, Crypt wing", opens: "Board 5 room" },
        { name: "Wasteland card", where: "Ruin Station, Wasteland wing", opens: "Vault loot room" },
        { name: "Last Resort card", where: "Ruin Station, Last Resort wing", opens: "Vault loot room" },
      ],
    }),
  );
  console.log("wrote companion data", { ores: ores.length, bodies: bodies.length, missions: Object.keys(pay).length, grids: grids.length, wikelo: wikelo.length });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
