import grids from "@/data/ship-grids-5.0.json";
import { holdProfit, type RankedRoute, type RouteQuote } from "@/lib/trade-route";

type GridShip = {
  name: string;
  shortName: string;
  scu: number | null;
  containerSizes: number[];
  cargo: boolean;
  loadingDock: boolean;
};

const ships = (grids as { ships: GridShip[] }).ships;

export function budgetHold(route: RankedRoute, budget: number, cargoScu: number): RankedRoute {
  const affordable = route.buy.price > 0 ? Math.floor(Math.max(0, budget) / route.buy.price) : 0;
  const hold = holdProfit({
    buyPrice: route.buy.price,
    sellPrice: route.sell.price,
    buyStock: Math.min(route.buy.stock || affordable, affordable),
    sellDemand: route.sell.stock,
    cargoScu: Math.min(cargoScu, affordable),
  });
  return { ...route, hold };
}

export function bestBuyers(sells: RouteQuote[], cargoScu: number, heldScu: number): { sell: RouteQuote; revenue: number; scu: number }[] {
  const scu = Math.max(0, Math.min(cargoScu, heldScu || cargoScu));
  return sells
    .filter((quote) => quote.price > 0)
    .map((sell) => {
      const loaded = sell.stock > 0 ? Math.min(scu, sell.stock) : scu;
      return { sell, scu: loaded, revenue: loaded * sell.price };
    })
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);
}

export function enRouteTrips(
  routes: RankedRoute[],
  origin: string,
  destination: string,
  stopLimit: number,
): RankedRoute[] {
  const from = origin.trim().toLowerCase();
  const to = destination.trim().toLowerCase();
  const limit = Math.max(1, Math.min(stopLimit || 3, 6));
  return routes
    .filter((route) => {
      const buy = `${route.buy.place} ${route.buy.terminal} ${route.buy.system ?? ""}`.toLowerCase();
      const sell = `${route.sell.place} ${route.sell.terminal} ${route.sell.system ?? ""}`.toLowerCase();
      const originOk = !from || buy.includes(from);
      const destOk = !to || sell.includes(to);
      return originOk && destOk;
    })
    .slice(0, limit);
}

export function cargoGridFit(shipName: string, boxScu: number, boxes: number): {
  ship: string;
  fits: boolean;
  reason: string;
  containerSizes: number[];
  capacityScu: number | null;
} {
  const needle = shipName.trim().toLowerCase();
  const ship =
    ships.find((entry) => entry.name.toLowerCase() === needle || entry.shortName.toLowerCase() === needle) ??
    ships.find((entry) => entry.name.toLowerCase().includes(needle) || entry.shortName.toLowerCase().includes(needle));
  if (!ship) {
    return { ship: shipName, fits: false, reason: "That ship is not in the UEX cargo-grid list.", containerSizes: [], capacityScu: null };
  }
  const total = Math.max(0, boxScu) * Math.max(0, boxes);
  const sizeOk = ship.containerSizes.length === 0 || ship.containerSizes.includes(boxScu);
  const capacityOk = ship.scu == null || total <= ship.scu;
  const fits = sizeOk && capacityOk;
  const reason = !sizeOk
    ? `${ship.name} does not list a ${boxScu} SCU container. It takes ${ship.containerSizes.join(", ") || "unknown"} SCU boxes.`
    : !capacityOk
      ? `${total} SCU does not fit in the ${ship.scu} SCU hold.`
      : `${boxes} × ${boxScu} SCU fits the ${ship.name} hold${ship.loadingDock ? ". This ship uses a loading dock." : "."}`;
  return { ship: ship.name, fits, reason, containerSizes: ship.containerSizes, capacityScu: ship.scu };
}
