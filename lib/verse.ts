import wikelo from "@/data/wikelo-5.0.json";
import zones from "@/data/contested-zones.json";
import { SALVAGE_REFERENCE } from "@/lib/mining";

export type WikeloTrade = {
  reward: string;
  contract: string;
  ingredients: { name: string; quantity: number }[];
  notes: string | null;
};

export function listWikelo(query = ""): WikeloTrade[] {
  const needle = query.trim().toLowerCase();
  return ((wikelo as { trades: WikeloTrade[] }).trades ?? []).filter(
    (trade) =>
      !needle ||
      trade.reward.toLowerCase().includes(needle) ||
      trade.contract.toLowerCase().includes(needle) ||
      trade.ingredients.some((item) => item.name.toLowerCase().includes(needle)),
  );
}

export function wikeloMissing(trade: WikeloTrade, have: Record<string, number>) {
  return trade.ingredients.map((item) => ({
    ...item,
    have: have[item.name] ?? 0,
    missing: Math.max(0, item.quantity - (have[item.name] ?? 0)),
  }));
}

export function contestedZones() {
  return zones as {
    source: string;
    zones: { name: string; system: string; boards: string; route: string[] }[];
    keycards: { name: string; where: string; opens: string }[];
  };
}

export function salvageReference() {
  return SALVAGE_REFERENCE;
}
