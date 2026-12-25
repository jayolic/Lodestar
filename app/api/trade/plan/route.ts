import { cleanQuery, jsonError } from "@/lib/http";
import { getCargoShip } from "@/lib/ships";
import { rankRoutes, type RouteQuote } from "@/lib/trade-route";
import { bestBuyers, budgetHold, cargoGridFit, enRouteTrips } from "@/lib/trade-plan";
import { commodityMarket } from "@/lib/uex";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const commodity = cleanQuery(url.searchParams.get("commodity"), 40);
  const shipName = cleanQuery(url.searchParams.get("ship"), 80);
  const budget = Number(url.searchParams.get("budget") ?? "0");
  const held = Number(url.searchParams.get("held") ?? "0");
  const origin = cleanQuery(url.searchParams.get("from"), 40) ?? "";
  const destination = cleanQuery(url.searchParams.get("to"), 40) ?? "";
  const stops = Number(url.searchParams.get("stops") ?? "3");
  const box = Number(url.searchParams.get("box") ?? "0");
  const boxes = Number(url.searchParams.get("boxes") ?? "0");

  if (!commodity || !/^[\w ()'-]+$/.test(commodity)) return jsonError("Invalid commodity", 400);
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
      price: quote.priceBuy,
      stock: quote.scuBuy,
    }));
    const sells: RouteQuote[] = market.sells.map((quote) => ({
      terminalId: quote.terminalId,
      terminal: quote.terminal,
      place: quote.place,
      system: quote.system,
      price: quote.priceSell,
      stock: quote.scuSell,
    }));
    const ranked = rankRoutes(buys, sells, ship.cargoScu);
    const budgeted = Number.isFinite(budget) && budget > 0 ? ranked.map((route) => budgetHold(route, budget, ship.cargoScu)) : ranked;
    return Response.json({
      source: "UEX Corp",
      ship,
      commodity: market.commodity,
      budget: Number.isFinite(budget) ? budget : 0,
      routes: budgeted.slice(0, 8),
      buyers: bestBuyers(sells, ship.cargoScu, Number.isFinite(held) ? held : ship.cargoScu),
      enRoute: enRouteTrips(budgeted, origin, destination, Number.isFinite(stops) ? stops : 3),
      grid: box > 0 ? cargoGridFit(ship.name, box, boxes || 1) : cargoGridFit(ship.name, 1, 1),
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "UEX API unavailable", 502);
  }
}
