import pages from "@/data/rsi-ship-pages.json";
import { getCargoShip, listCargoShips, type CargoShip } from "@/lib/ships";

export type HullKind = "fighter" | "gunship" | "cargo" | "capital" | "explorer" | "ground" | "mining" | "starter";

export type ShipVisual = {
  query: string;
  name: string;
  manufacturer: string | null;
  role: string | null;
  cargoScu: number | null;
  hull: HullKind;
  matched: boolean;
  model: "rsi-holoviewer" | "unmapped";
  pageUrl: string | null;
};

type PledgeShip = {
  name: string | null;
  gameName: string | null;
  className: string | null;
  manufacturer: string | null;
  pageUrl: string | null;
};

const pledgeShips = (pages as { ships: PledgeShip[] }).ships;

const GROUND_HINTS = ["ursa", "cyclone", "roc", "mule", "spartan", "ballista", "nova", "storm", "ptv", "x1", "dragonfly", "nox", "ranger"];

export function normalizeShipName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_./]+/g, " ")
    .replace(/[^a-z0-9+ ]+/g, " ")
    .replace(/\b(aegs|anvl|crus|drak|misc|orig|rsi|cnou|banu|espr|gama|krig|tmbl|vncl|aopoa|xian|mirai)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hullKindFromRole(role: string | null, vehicleType: string | null, name: string | null): HullKind {
  const type = (vehicleType ?? "").toLowerCase();
  const label = `${role ?? ""} ${name ?? ""}`.toLowerCase();
  if (type.includes("ground") || type.includes("gravlev") || GROUND_HINTS.some((hint) => label.includes(hint))) return "ground";
  if (/(mining|prospector|mole|arrastra|orion)/.test(label)) return "mining";
  if (/(capital|frigate|corvette|carrier|destroyer|polaris|890|javelin|hammerhead|nautilus|idris|kraken)/.test(label)) return "capital";
  if (/(starter)/.test(label)) return "starter";
  if (/(freight|cargo|hauler|transport|refuel)/.test(label)) return "cargo";
  if (/(gunship|dropship|bomber)/.test(label)) return "gunship";
  if (/(fighter|interceptor|racer|racing|interdiction)/.test(label)) return "fighter";
  if (/(pathfinder|expedition|exploration|touring|medical|recovery|generalist|modular)/.test(label)) return "explorer";
  return "explorer";
}

export function matchCatalogShip(vehicle: string | null | undefined): CargoShip | null {
  if (!vehicle?.trim()) return null;
  const exact = getCargoShip(vehicle);
  if (exact) return exact;
  const needle = normalizeShipName(vehicle);
  if (!needle) return null;
  const ships = listCargoShips();
  const ranked = ships
    .map((ship) => {
      const name = normalizeShipName(ship.name);
      if (name === needle) return { ship, score: 100 };
      if (needle.includes(name) || name.includes(needle)) return { ship, score: Math.min(name.length, needle.length) };
      const parts = needle.split(" ").filter((part) => part.length > 2);
      const hit = parts.filter((part) => name.includes(part)).length;
      return { ship, score: hit >= 2 ? hit : 0 };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.ship ?? null;
}

function pledgeLabels(ship: PledgeShip): string[] {
  return [ship.gameName, ship.name, ship.className].filter((value): value is string => Boolean(value?.trim()));
}

export function matchPledgeShip(vehicle: string | null | undefined, className?: string | null): PledgeShip | null {
  const queries = [vehicle, className].filter((value): value is string => Boolean(value?.trim()));
  if (queries.length === 0) return null;
  let best: { ship: PledgeShip; score: number } | null = null;
  for (const ship of pledgeShips) {
    const labels = pledgeLabels(ship).map(normalizeShipName).filter(Boolean);
    let score = 0;
    for (const query of queries) {
      const needle = normalizeShipName(query);
      if (!needle) continue;
      for (const label of labels) {
        if (label === needle) score = Math.max(score, 1000 + label.length);
        else if (label.includes(needle) || needle.includes(label)) score = Math.max(score, Math.min(label.length, needle.length));
      }
    }
    if (score <= 0) continue;
    if (ship.pageUrl) score += 50;
    if (!best || score > best.score) best = { ship, score };
  }
  return best?.ship ?? null;
}

export function resolveShipVisual(
  vehicle: string | null | undefined,
  extras?: { manufacturer?: string | null; role?: string | null; vehicleType?: string | null; className?: string | null },
): ShipVisual {
  const query = vehicle?.trim() || "Unknown ship";
  const matched = matchCatalogShip(vehicle);
  const pledge = matchPledgeShip(vehicle, extras?.className ?? extras?.role ?? null);
  const name = pledge?.gameName ?? pledge?.name ?? matched?.name ?? query;
  const manufacturer = matched?.manufacturer ?? pledge?.manufacturer ?? extras?.manufacturer ?? null;
  const role = matched?.role ?? extras?.role ?? null;
  const pageUrl = pledge?.pageUrl ?? null;
  return {
    query,
    name,
    manufacturer,
    role,
    cargoScu: matched?.cargoScu ?? null,
    hull: hullKindFromRole(role, extras?.vehicleType ?? null, name),
    matched: Boolean(matched || pledge),
    model: pageUrl ? "rsi-holoviewer" : "unmapped",
    pageUrl,
  };
}

export function hologramFrameSrc(pageUrl: string | null): string | null {
  if (!pageUrl) return null;
  try {
    const url = new URL(pageUrl);
    if (url.hostname !== "robertsspaceindustries.com" && url.hostname !== "www.robertsspaceindustries.com") return null;
    if (!url.pathname.includes("/pledge/ships/")) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

export function catalogShipVisuals(): ShipVisual[] {
  return listCargoShips().map((ship) => resolveShipVisual(ship.name, { manufacturer: ship.manufacturer, role: ship.role }));
}

export function shipModelReport(): { realModels: string[]; unmapped: string[]; standIns: string[] } {
  const visuals = catalogShipVisuals();
  return {
    realModels: visuals.filter((ship) => ship.pageUrl).map((ship) => ship.name),
    unmapped: visuals.filter((ship) => !ship.pageUrl).map((ship) => ship.name),
    standIns: [],
  };
}
