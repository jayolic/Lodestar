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
      "User-Agent": "Lodestar/1.0 (personal Star Citizen overlay)",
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
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

export type MarketQuote = {
  terminalId: number;
  terminal: string;
  place: string;
  system: string | null;
  planet: string | null;
  orbit: string | null;
  moon: string | null;
  priceBuy: number;
  priceSell: number;
  scuBuy: number;
  scuSell: number;
};

export type SuggestedRoute = {
  buyTerminalId: number;
  sellTerminalId: number;
  buyTerminal: string;
  sellTerminal: string;
  buyPlace: string;
  sellPlace: string;
  buySystem: string | null;
  sellSystem: string | null;
  priceBuy: number;
  priceSell: number;
  scuBuy: number;
  scuSell: number;
  distanceGm: number | null;
};

export async function commodityMarket(name: string): Promise<{
  commodity: TradeCommodity;
  buys: MarketQuote[];
  sells: MarketQuote[];
  routes: SuggestedRoute[];
  reportedVersion: string | null;
} | null> {
  const commodities = await listCommodities();
  const commodity = commodities.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!commodity) return null;

  const [priceData, routeData] = await Promise.all([
    uexGet(`/commodities_prices?commodity_name=${encodeURIComponent(commodity.name)}`),
    uexGet(`/commodities_routes?id_commodity=${commodity.id}`),
  ]);

  const quotes = (Array.isArray(priceData) ? priceData : []).flatMap((entry) => {
    const row = asRecord(entry);
    if (stringOf(row.commodity_name)?.toLowerCase() !== commodity.name.toLowerCase()) return [];
    const terminalId = numberOf(row.id_terminal);
    const terminal = stringOf(row.terminal_name);
    if (terminalId == null || !terminal) return [];
    return [
      {
        terminalId,
        terminal,
        place: placeOf(row),
        system: stringOf(row.star_system_name),
        planet: stringOf(row.planet_name),
        orbit: stringOf(row.orbit_name),
        moon: stringOf(row.moon_name),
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
    .map((quote) => ({
      terminalId: quote.terminalId,
      terminal: quote.terminal,
      place: quote.place,
      system: quote.system,
      planet: quote.planet,
      orbit: quote.orbit,
      moon: quote.moon,
      priceBuy: quote.priceBuy,
      priceSell: quote.priceSell,
      scuBuy: quote.scuBuy,
      scuSell: quote.scuSell,
    }));
  const sells = quotes
    .filter((quote) => quote.priceSell > 0)
    .sort((a, b) => b.priceSell - a.priceSell)
    .map((quote) => ({
      terminalId: quote.terminalId,
      terminal: quote.terminal,
      place: quote.place,
      system: quote.system,
      planet: quote.planet,
      orbit: quote.orbit,
      moon: quote.moon,
      priceBuy: quote.priceBuy,
      priceSell: quote.priceSell,
      scuBuy: quote.scuBuy,
      scuSell: quote.scuSell,
    }));

  const routes = (Array.isArray(routeData) ? routeData : []).flatMap((entry) => {
    const row = asRecord(entry);
    const buyTerminalId = numberOf(row.id_terminal_origin);
    const sellTerminalId = numberOf(row.id_terminal_destination);
    const buyTerminal = stringOf(row.origin_terminal_name);
    const sellTerminal = stringOf(row.destination_terminal_name);
    const priceBuy = numberOf(row.price_origin) ?? 0;
    const priceSell = numberOf(row.price_destination) ?? 0;
    if (buyTerminalId == null || sellTerminalId == null || !buyTerminal || !sellTerminal) return [];
    if (priceBuy <= 0 || priceSell <= priceBuy) return [];
    return [
      {
        buyTerminalId,
        sellTerminalId,
        buyTerminal,
        sellTerminal,
        buyPlace: stringOf(row.origin_orbit_name) ?? stringOf(row.origin_planet_name) ?? buyTerminal,
        sellPlace:
          stringOf(row.destination_orbit_name) ?? stringOf(row.destination_planet_name) ?? sellTerminal,
        buySystem: stringOf(row.origin_star_system_name),
        sellSystem: stringOf(row.destination_star_system_name),
        priceBuy,
        priceSell,
        scuBuy: numberOf(row.scu_origin) ?? 0,
        scuSell: numberOf(row.scu_destination) ?? 0,
        distanceGm: numberOf(row.distance),
      },
    ];
  });

  return {
    commodity,
    buys,
    sells,
    routes,
    reportedVersion: quotes.find((quote) => quote.gameVersion)?.gameVersion ?? null,
  };
}

export async function terminalDistance(originId: number, destinationId: number): Promise<number | null> {
  const data = await uexGet(
    `/terminals_distances?id_terminal_origin=${originId}&id_terminal_destination=${destinationId}`,
  );
  const row = asRecord(data);
  return numberOf(row.distance);
}
