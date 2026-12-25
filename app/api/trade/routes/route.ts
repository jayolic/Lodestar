import { cleanQuery, jsonError } from "@/lib/http";
import { getCargoShip } from "@/lib/ships";
import { holdProfit, rankRoutes, type RouteQuote } from "@/lib/trade-route";
import { commodityMarket, terminalDistance } from "@/lib/uex";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const commodity = cleanQuery(url.searchParams.get("commodity"), 40);
  const shipName = cleanQuery(url.searchParams.get("ship"), 80);
  const buyId = terminalId(url.searchParams.get("buy"));
  const sellId = terminalId(url.searchParams.get("sell"));

  if (!commodity || !/^[\w ()'-]+$/.test(commodity)) {
    return jsonError("Invalid commodity", 400);
  }
  if (!shipName) return jsonError("Pick a ship", 400);

  const ship = getCargoShip(shipName);
  if (!ship) return jsonError("That ship is not in the 5.0 cargo list", 400);

  try {
    const market = await commodityMarket(commodity);
    if (!market) return jsonError("No UEX commodity matches that name", 404);

    const buys: RouteQuote[] = market.buys.map((quote) => ({
      terminalId: quote.terminalId,
      terminal: quote.terminal,
      place: quote.place,
      system: quote.system,
      planet: quote.planet,
      orbit: quote.orbit,
      moon: quote.moon,
      price: quote.priceBuy,
      stock: quote.scuBuy,
    }));
    const sells: RouteQuote[] = market.sells.map((quote) => ({
      terminalId: quote.terminalId,
      terminal: quote.terminal,
      place: quote.place,
      system: quote.system,
      planet: quote.planet,
      orbit: quote.orbit,
      moon: quote.moon,
      price: quote.priceSell,
      stock: quote.scuSell,
    }));

    const distanceByPair = new Map(
      market.routes.map((route) => [`${route.buyTerminalId}:${route.sellTerminalId}`, route.distanceGm]),
    );
    const ranked = rankRoutes(buys, sells, ship.cargoScu, (from, to) => distanceByPair.get(`${from}:${to}`) ?? null);
    const shown = ranked.slice(0, 8);
    await Promise.all(
      shown.map(async (route) => {
        if (route.distanceGm != null) return;
        route.distanceGm = await terminalDistance(route.buy.terminalId, route.sell.terminalId);
      }),
    );

    let selected = null;
    if (buyId != null && sellId != null) {
      const buy = buys.find((quote) => quote.terminalId === buyId);
      const sell = sells.find((quote) => quote.terminalId === sellId);
      if (!buy || !sell) return jsonError("That buy or sell terminal has no UEX price for this commodity", 400);
      if (buy.terminalId === sell.terminalId) return jsonError("Pick two different terminals", 400);
      const known = distanceByPair.get(`${buy.terminalId}:${sell.terminalId}`);
      const distanceGm = known ?? (await terminalDistance(buy.terminalId, sell.terminalId));
      selected = {
        buy,
        sell,
        distanceGm,
        hold: holdProfit({
          buyPrice: buy.price,
          sellPrice: sell.price,
          buyStock: buy.stock,
          sellDemand: sell.stock,
          cargoScu: ship.cargoScu,
        }),
      };
    }

    return Response.json({
      source: "UEX Corp",
      ship,
      commodity: market.commodity,
      reportedVersion: market.reportedVersion,
      buys,
      sells,
      routes: shown,
      best: shown[0] ?? null,
      selected,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UEX API unavailable";
    return jsonError(message, 502);
  }
}

function terminalId(value: string | null): number | null {
  if (!value) return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) return null;
  return id;
}
