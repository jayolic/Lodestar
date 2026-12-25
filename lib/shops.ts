import { cacheLife } from "next/cache";

const UEX = "https://api.uexcorp.uk/2.0";

async function uexGet(path: string): Promise<unknown> {
  "use cache";
  cacheLife("minutes");
  const response = await fetch(`${UEX}${path}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Lodestar/1.0 (personal Star Citizen overlay)",
    },
  });
  if (!response.ok) throw new Error(`UEX API returned ${response.status}`);
  const payload = (await response.json()) as { status?: string; data?: unknown };
  if (payload.status !== "ok") throw new Error("UEX API did not return shop data");
  return payload.data;
}

export type ShopListing = {
  kind: "item" | "ship";
  name: string;
  terminal: string;
  place: string;
  priceBuy: number;
  priceSell: number;
};

export async function findShops(query: string): Promise<ShopListing[]> {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const [items, ships, terminals] = await Promise.all([
    uexGet("/items_prices_all"),
    uexGet("/vehicles_purchases_prices_all"),
    uexGet("/terminals"),
  ]);
  const terminalPlace = new Map<number, { name: string; place: string }>();
  for (const entry of Array.isArray(terminals) ? terminals : []) {
    const row = asRecord(entry);
    const id = numberOf(row.id);
    const name = stringOf(row.displayname) ?? stringOf(row.name);
    if (id == null || !name) continue;
    terminalPlace.set(id, {
      name,
      place:
        stringOf(row.city_name) ??
        stringOf(row.space_station_name) ??
        stringOf(row.outpost_name) ??
        stringOf(row.moon_name) ??
        stringOf(row.planet_name) ??
        stringOf(row.star_system_name) ??
        name,
    });
  }

  const listings: ShopListing[] = [];
  for (const entry of Array.isArray(items) ? items : []) {
    const row = asRecord(entry);
    const name = stringOf(row.item_name);
    if (!name || !name.toLowerCase().includes(needle)) continue;
    const terminalId = numberOf(row.id_terminal);
    const terminal = (terminalId != null ? terminalPlace.get(terminalId) : null) ?? {
      name: stringOf(row.terminal_name) ?? "Unknown shop",
      place: stringOf(row.terminal_name) ?? "Unknown location",
    };
    listings.push({
      kind: "item",
      name,
      terminal: terminal.name,
      place: terminal.place,
      priceBuy: numberOf(row.price_buy) ?? 0,
      priceSell: numberOf(row.price_sell) ?? 0,
    });
  }

  const vehicles = await uexGet("/vehicles");
  const vehicleName = new Map<number, string>();
  for (const entry of Array.isArray(vehicles) ? vehicles : []) {
    const row = asRecord(entry);
    const id = numberOf(row.id);
    const name = stringOf(row.name_full) ?? stringOf(row.name);
    if (id != null && name) vehicleName.set(id, name);
  }
  for (const entry of Array.isArray(ships) ? ships : []) {
    const row = asRecord(entry);
    const id = numberOf(row.id_vehicle);
    const name = (id != null ? vehicleName.get(id) : null) ?? stringOf(row.vehicle_name);
    if (!name || !name.toLowerCase().includes(needle)) continue;
    listings.push({
      kind: "ship",
      name,
      terminal: stringOf(row.terminal_name) ?? "Ship shop",
      place:
        stringOf(row.city_name) ??
        stringOf(row.space_station_name) ??
        stringOf(row.planet_name) ??
        stringOf(row.star_system_name) ??
        stringOf(row.terminal_name) ??
        "Location not listed",
      priceBuy: numberOf(row.price_buy) ?? 0,
      priceSell: 0,
    });
  }

  const seen = new Set<string>();
  return listings
    .filter((listing) => listing.priceBuy > 0 || listing.priceSell > 0)
    .filter((listing) => {
      const key = `${listing.kind}|${listing.name}|${listing.terminal}|${listing.place}|${listing.priceBuy}|${listing.priceSell}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.priceBuy - b.priceBuy || a.name.localeCompare(b.name))
    .slice(0, 40);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
function stringOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}
function numberOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}
