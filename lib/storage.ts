import { normalizeName } from "@/lib/names";
import type { AcceptedContract, OwnedBlueprint } from "@/lib/types";

const KEY = "lodestar.v1";
const LEGACY_KEY = "chartroom.v1";

export type SavedState = {
  owned: OwnedBlueprint[];
  contracts: AcceptedContract[];
  showUnreleased: boolean;
};

const EMPTY: SavedState = {
  owned: [],
  contracts: [],
  showUnreleased: false,
};

export function readSavedRaw(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(KEY) ?? window.localStorage.getItem(LEGACY_KEY) ?? "";
}

export function loadState(): SavedState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = readSavedRaw();
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    return {
      owned: Array.isArray(parsed.owned) ? parsed.owned : [],
      contracts: Array.isArray(parsed.contracts) ? parsed.contracts : [],
      showUnreleased: parsed.showUnreleased === true,
    };
  } catch {
    return EMPTY;
  }
}

export function saveState(state: SavedState) {
  window.localStorage.setItem(KEY, JSON.stringify(state));
}

export function ownedKeys(owned: OwnedBlueprint[]): string[] {
  return owned.map((item) => item.key || normalizeName(item.name));
}

export function upsertOwned(
  owned: OwnedBlueprint[],
  name: string,
  source: OwnedBlueprint["source"],
  receivedAt: string | null,
): OwnedBlueprint[] {
  const key = normalizeName(name);
  if (!key) return owned;
  if (owned.some((item) => item.key === key)) return owned;
  return [...owned, { name, key, receivedAt, source }];
}
