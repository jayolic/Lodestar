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
  model: "stand-in";
};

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

export function resolveShipVisual(vehicle: string | null | undefined, extras?: { manufacturer?: string | null; role?: string | null; vehicleType?: string | null }): ShipVisual {
  const query = vehicle?.trim() || "Unknown ship";
  const matched = matchCatalogShip(vehicle);
  const name = matched?.name ?? query;
  const manufacturer = matched?.manufacturer ?? extras?.manufacturer ?? null;
  const role = matched?.role ?? extras?.role ?? null;
  return {
    query,
    name,
    manufacturer,
    role,
    cargoScu: matched?.cargoScu ?? null,
    hull: hullKindFromRole(role, extras?.vehicleType ?? null, name),
    matched: Boolean(matched),
    model: "stand-in",
  };
}

export function catalogShipVisuals(): ShipVisual[] {
  return listCargoShips().map((ship) => resolveShipVisual(ship.name, { manufacturer: ship.manufacturer, role: ship.role }));
}

export function shipModelReport(): { realModels: string[]; standIns: string[] } {
  return {
    realModels: [],
    standIns: catalogShipVisuals().map((ship) => ship.name),
  };
}
