export type RouteQuote = {
  terminalId: number;
  terminal: string;
  place: string;
  system: string | null;
  planet?: string | null;
  orbit?: string | null;
  moon?: string | null;
  price: number;
  stock: number;
};

export type HoldProfit = {
  cargoScu: number;
  loadedScu: number;
  limitedBy: "hold" | "buy stock" | "sell demand" | "hold and stock";
  investment: number;
  revenue: number;
  profit: number;
  profitPerScu: number;
};

export type RankedRoute = {
  buy: RouteQuote;
  sell: RouteQuote;
  distanceGm: number | null;
  hold: HoldProfit;
};

export function holdProfit(input: {
  buyPrice: number;
  sellPrice: number;
  buyStock: number;
  sellDemand: number;
  cargoScu: number;
}): HoldProfit {
  const cargoScu = Math.max(0, input.cargoScu);
  const caps: { scu: number; reason: HoldProfit["limitedBy"] }[] = [{ scu: cargoScu, reason: "hold" }];
  if (input.buyStock > 0) caps.push({ scu: input.buyStock, reason: "buy stock" });
  if (input.sellDemand > 0) caps.push({ scu: input.sellDemand, reason: "sell demand" });
  const loadedScu = Math.min(...caps.map((cap) => cap.scu));
  const reasons = caps.filter((cap) => cap.scu === loadedScu).map((cap) => cap.reason);
  const limitedBy =
    reasons.includes("hold") && reasons.length > 1
      ? "hold and stock"
      : (reasons[0] ?? "hold");
  const profitPerScu = input.sellPrice - input.buyPrice;
  return {
    cargoScu,
    loadedScu,
    limitedBy,
    investment: loadedScu * input.buyPrice,
    revenue: loadedScu * input.sellPrice,
    profit: loadedScu * profitPerScu,
    profitPerScu,
  };
}

export function rankRoutes(
  buys: RouteQuote[],
  sells: RouteQuote[],
  cargoScu: number,
  distanceOf: (buyId: number, sellId: number) => number | null = () => null,
): RankedRoute[] {
  const routes: RankedRoute[] = [];
  for (const buy of buys) {
    for (const sell of sells) {
      if (buy.terminalId === sell.terminalId) continue;
      if (sell.price <= buy.price) continue;
      routes.push({
        buy,
        sell,
        distanceGm: distanceOf(buy.terminalId, sell.terminalId),
        hold: holdProfit({
          buyPrice: buy.price,
          sellPrice: sell.price,
          buyStock: buy.stock,
          sellDemand: sell.stock,
          cargoScu,
        }),
      });
    }
  }
  return routes.sort((a, b) => b.hold.profit - a.hold.profit || (a.distanceGm ?? 9999) - (b.distanceGm ?? 9999));
}
