import snapshot from "@/data/mining-5.0.json";

export type OreLocation = {
  name: string;
  system: string;
  type: string | null;
  parent: string | null;
  spawnPercent: number | null;
  qualityMin: number | null;
  qualityMax: number | null;
  resistance: number | null;
  instability: number | null;
  clusterMin: number | null;
  clusterMax: number | null;
};

export type OreRecord = {
  name: string;
  wikiName: string;
  slug: string;
  kind: string;
  signature: number | null;
  maxCluster: number | null;
  systems: string[];
  locations: OreLocation[];
};

type MiningSnapshot = {
  source: string;
  signatures: Record<string, { signature: number; maxCluster: number }>;
  rocSignature: number;
  handSignature: number;
  ores: OreRecord[];
  lasers: { name: string; ship: string; power: string; note: string }[];
  modules: { name: string; effect: string }[];
  gadgets: { name: string; effect: string }[];
  refineryMethods: { name: string; code: string; yield: number; cost: number; speed: number }[];
};

const data = snapshot as MiningSnapshot;

export function miningMeta() {
  return { source: data.source, lasers: data.lasers, modules: data.modules, gadgets: data.gadgets, methods: data.refineryMethods };
}

export function listOres(query = ""): OreRecord[] {
  const needle = query.trim().toLowerCase();
  return data.ores.filter((ore) => !needle || ore.name.toLowerCase().includes(needle) || ore.kind.toLowerCase().includes(needle));
}

export type MiningPlace = {
  name: string;
  system: string;
  type: string | null;
  parent: string | null;
  ores: { name: string; spawnPercent: number | null; kind: string }[];
};

export function listMiningPlaces(query = ""): MiningPlace[] {
  const needle = query.trim().toLowerCase();
  const places = new Map<string, MiningPlace>();
  for (const ore of data.ores) {
    for (const location of ore.locations) {
      const key = `${location.system}::${location.name}`;
      const current = places.get(key) ?? {
        name: location.name,
        system: location.system,
        type: location.type,
        parent: location.parent,
        ores: [],
      };
      if (!current.ores.some((entry) => entry.name === ore.name)) {
        current.ores.push({ name: ore.name, spawnPercent: location.spawnPercent, kind: ore.kind });
      }
      places.set(key, current);
    }
  }
  return [...places.values()]
    .filter((place) => {
      if (!needle) return true;
      return (
        place.name.toLowerCase().includes(needle) ||
        place.system.toLowerCase().includes(needle) ||
        (place.parent ?? "").toLowerCase().includes(needle) ||
        place.ores.some((ore) => ore.name.toLowerCase().includes(needle))
      );
    })
    .sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name));
}

export function getOre(name: string): OreRecord | null {
  const needle = name.trim().toLowerCase();
  return data.ores.find((ore) => ore.name.toLowerCase() === needle) ?? null;
}

export type SignatureHit = {
  ore: string;
  rocks: number;
  signature: number;
  kind: "ship" | "roc" | "hand";
};

export function signatureTable() {
  return Object.entries(data.signatures)
    .map(([ore, row]) => ({
      ore,
      signature: row.signature,
      maxCluster: row.maxCluster,
      clusters: Array.from({ length: row.maxCluster }, (_, index) => row.signature * (index + 1)),
    }))
    .sort((a, b) => a.ore.localeCompare(b.ore));
}

export function lookupSignature(value: number): SignatureHit[] {
  if (!Number.isFinite(value) || value <= 0) return [];
  const hits: SignatureHit[] = [];
  for (const [ore, row] of Object.entries(data.signatures)) {
    for (let rocks = 1; rocks <= row.maxCluster; rocks += 1) {
      if (row.signature * rocks === value) hits.push({ ore, rocks, signature: value, kind: "ship" });
    }
  }
  for (let rocks = 1; rocks <= 8; rocks += 1) {
    if (data.rocSignature * rocks === value) hits.push({ ore: "ROC / ATLS gem cluster", rocks, signature: value, kind: "roc" });
    if (data.handSignature * rocks === value) hits.push({ ore: "Hand mineable cluster", rocks, signature: value, kind: "hand" });
  }
  return hits;
}

export function loadoutAdvice(input: { ore: string; resistance?: number | null; instability?: number | null; ship?: string }) {
  const ore = getOre(input.ore);
  const rawResistance = input.resistance ?? ore?.locations.find((location) => location.resistance != null)?.resistance ?? 0.4;
  const resistance = rawResistance > 1 ? rawResistance / 100 : rawResistance;
  const instability = input.instability ?? ore?.locations.find((location) => location.instability != null)?.instability ?? 200;
  const hard = resistance >= 0.7;
  const unstable = instability >= 500;
  const mole = (input.ship ?? "").toLowerCase().includes("mole");
  const laser = mole ? (hard ? "Helix II" : "Helix I") : hard ? "Hofstede-S1" : unstable ? "Lancet MH1" : "Arbor MH1";
  const modules = [
    hard ? "Surge" : "Rieger C3",
    unstable ? "Brandt" : "FLTR-XL",
    unstable ? "Lifeline" : "Stampede",
  ];
  const gadget = hard ? "Okunis" : unstable ? "Bexalite gadget" : "Optimum";
  return {
    ore: ore?.name ?? input.ore,
    laser,
    modules,
    gadget,
    note: hard
      ? "This rock is resistant. Use a high-power laser and keep the charge in the green window."
      : unstable
        ? "This rock is unstable. Use a wider window and lower instability before you add power."
        : "A stock mining laser can crack this rock. Scan mass and resistance before you commit.",
  };
}

export function rockScanHelp(input: { signature?: number | null; mass?: number | null; resistance?: number | null; instability?: number | null; composition?: string | null }) {
  const hits = input.signature != null ? lookupSignature(input.signature) : [];
  const named = input.composition?.trim() ? getOre(input.composition) : hits[0] ? getOre(hits[0].ore) : null;
  return {
    hits,
    ore: named,
    advice: named ? loadoutAdvice({ ore: named.name, resistance: input.resistance, instability: input.instability }) : null,
    massNote:
      input.mass != null
        ? `Scanned mass ${input.mass}. Larger rocks need more laser power. If one head cannot fill the window, use a second MOLE head or a stronger laser.`
        : "Type the scanner signature, or the mass, resistance, and instability from your own scan. Lodestar does not read another player's screen.",
  };
}

export function refineryRemaining(startedAt: string, minutes: number, now = Date.now()): { remainingMs: number; ready: boolean } {
  const start = Date.parse(startedAt);
  const remainingMs = Number.isFinite(start) ? start + minutes * 60_000 - now : 0;
  return { remainingMs: Math.max(0, remainingMs), ready: remainingMs <= 0 };
}

export function refineryMinutesLeft(remainingMs: number, durationMinutes: number): number {
  const capped = Math.min(Math.max(0, remainingMs), Math.max(0, durationMinutes) * 60_000);
  if (capped <= 0) return 0;
  return Math.ceil(capped / 60_000);
}

export const SALVAGE_REFERENCE = [
  { name: "Recycled Material Composite", aka: "RMC", how: "Hull scraping", note: "Scrape hull panels. Sell RMC or keep it for crafting." },
  { name: "Construction Materials", aka: "CM", how: "Structural salvage", note: "Break down ship structure after the hull is scraped." },
  { name: "Construction Rubble", aka: "Rubble", how: "Fracture salvage", note: "Leftover from a fracture. Lower value than RMC." },
  { name: "Ship weapons and components", aka: "Loot", how: "Component salvage", note: "Pull guns, coolers, and shields before you scrape, or after a soft-death." },
];

export const SALVAGE_SHIPS = [
  { name: "Drake Vulture", role: "Light salvage", note: "One scrape head. Fits a small crew and a short wreck run." },
  { name: "MISC Fortune", role: "Light salvage", note: "Salvage starter with a scrape head and a small cargo hold." },
  { name: "Aegis Reclaimer", role: "Heavy salvage", note: "Fracture and scrape a large hull. Needs a crew for the full loop." },
  { name: "Aegis Salvation", role: "Salvage", note: "Salvage hull listed with the 5.0 ship pages Lodestar already maps." },
];

export function rankLabel(value: number): string {
  if (value >= 3) return "High";
  if (value <= 1) return "Low";
  return "Medium";
}
