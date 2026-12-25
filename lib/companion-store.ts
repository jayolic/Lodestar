export const COMPANION_KEY = "lodestar.companion.v1";

export type CraftPlanItem = {
  id: string;
  blueprintUuid: string;
  name: string;
  done: boolean;
};

export type StockItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  location: string;
  quality: number | null;
  inTransit: boolean;
};

export type LedgerEntry = {
  id: string;
  at: string;
  amount: number;
  kind: "income" | "spend";
  note: string;
};

export type RefineryOrder = {
  id: string;
  ore: string;
  scu: number;
  quality: number | null;
  method: string;
  station: string;
  startedAt: string;
  minutes: number;
  collected: boolean;
};

export type HaulStop = {
  id: string;
  title: string;
  pickup: string;
  dropoff: string;
  scu: number;
  pay: number | null;
  loaded: boolean;
  delivered: boolean;
};

export type NavTarget = {
  body: string;
  latitude: number;
  longitude: number;
  heightM: number;
};

export type CompanionState = {
  craftPlan: CraftPlanItem[];
  stock: StockItem[];
  ledger: LedgerEntry[];
  refinery: RefineryOrder[];
  hauls: HaulStop[];
  navTarget: NavTarget | null;
  wikeloHave: Record<string, number>;
};

const EMPTY: CompanionState = {
  craftPlan: [],
  stock: [],
  ledger: [],
  refinery: [],
  hauls: [],
  navTarget: null,
  wikeloHave: {},
};

export function loadCompanion(): CompanionState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(COMPANION_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<CompanionState>;
    return {
      craftPlan: Array.isArray(parsed.craftPlan) ? parsed.craftPlan : [],
      stock: Array.isArray(parsed.stock) ? parsed.stock : [],
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
      refinery: Array.isArray(parsed.refinery) ? parsed.refinery : [],
      hauls: Array.isArray(parsed.hauls) ? parsed.hauls : [],
      navTarget: parsed.navTarget ?? null,
      wikeloHave: parsed.wikeloHave && typeof parsed.wikeloHave === "object" ? parsed.wikeloHave : {},
    };
  } catch {
    return EMPTY;
  }
}

export function saveCompanion(state: CompanionState) {
  window.localStorage.setItem(COMPANION_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event("lodestar-companion"));
}

export function ledgerBalance(entries: LedgerEntry[]): number {
  return entries.reduce((sum, entry) => sum + (entry.kind === "income" ? entry.amount : -entry.amount), 0);
}

export function stockByLocation(stock: StockItem[]): { location: string; items: StockItem[] }[] {
  const groups = new Map<string, StockItem[]>();
  for (const item of stock) {
    const key = item.inTransit ? "In transit" : item.location.trim() || "Unplaced";
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([location, items]) => ({ location, items }));
}
