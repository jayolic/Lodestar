import { cacheLife } from "next/cache";

const UEX = "https://api.uexcorp.uk/2.0";

export type TradeCommodity = {
  id: number;
  name: string;
  code: string;
  illegal: boolean;
};

export type TradeQuote = {
  terminal: string;
  place: string;
  system: string | null;
  priceBuy: number;
  priceSell: number;
  scuBuy: number;
  scuSell: number;
  gameVersion: string | null;
};

export type TradeLookup = {
  commodity: TradeCommodity;
  buys: TradeQuote[];
  sells: TradeQuote[];
  reportedVersion: string | null;
};

async function uexGet(path: string): Promise<unknown> {
  "use cache";
  cacheLife("minutes");

  const response = await fetch(`${UEX}${path}`, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Chartroom/1.0 (personal Star Citizen overlay)",
    },
  });

  if (!response.ok) {
    throw new Error(`UEX API returned ${response.status}`);
  }

  const payload = (await response.json()) as { status?: string; data?: unknown };
  if (payload.status !== "ok") {
    throw new Error("UEX API did not return prices");
  }
  return payload.data;
}

export async function listCommodities(): Promise<TradeCommodity[]> {
  const data = await uexGet("/commodities");
  if (!Array.isArray(data)) return [];
  return data.flatMap((entry) => {
    const row = asRecord(entry);
    const id = numberOf(row.id);
    const name = stringOf(row.name);
    const code = stringOf(row.code);
    if (id == null || !name || !code) return [];
    if (row.is_visible === 0) return [];
    return [{ id, name, code, illegal: row.is_illegal === 1 }];
  });
}

export async function lookupCommodity(name: string): Promise<TradeLookup | null> {
  const commodities = await listCommodities();
  const commodity = commodities.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!commodity) return null;

  const data = await uexGet(`/commodities_prices?commodity_name=${encodeURIComponent(commodity.name)}`);
  const rows = Array.isArray(data) ? data : [];
  const quotes = rows.flatMap((entry) => {
    const row = asRecord(entry);
    if (stringOf(row.commodity_name)?.toLowerCase() !== commodity.name.toLowerCase()) return [];
    const terminal = stringOf(row.terminal_name);
    if (!terminal) return [];
    return [
      {
        terminal,
        place: placeOf(row),
        system: stringOf(row.star_system_name),
        priceBuy: numberOf(row.price_buy) ?? 0,
        priceSell: numberOf(row.price_sell) ?? 0,
        scuBuy: numberOf(row.scu_buy) ?? 0,
        scuSell: numberOf(row.scu_sell) ?? 0,
        gameVersion: stringOf(row.game_version),
      },
    ];
  });

  const buys = quotes
    .filter((quote) => quote.priceBuy > 0)
    .sort((a, b) => a.priceBuy - b.priceBuy)
    .slice(0, 6);
  const sells = quotes
    .filter((quote) => quote.priceSell > 0)
    .sort((a, b) => b.priceSell - a.priceSell)
    .slice(0, 6);

  return {
    commodity,
    buys,
    sells,
    reportedVersion: quotes.find((quote) => quote.gameVersion)?.gameVersion ?? null,
  };
}

function placeOf(row: Record<string, unknown>): string {
  return (
    stringOf(row.city_name) ??
    stringOf(row.space_station_name) ??
    stringOf(row.outpost_name) ??
    stringOf(row.moon_name) ??
    stringOf(row.planet_name) ??
    "Unknown location"
  );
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
