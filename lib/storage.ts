import { keepActiveContracts } from "@/lib/contracts";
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
      owned: Array.isArray(parsed.owned) ? parsed.owned.flatMap(asOwned) : [],
      contracts: keepActiveContracts(Array.isArray(parsed.contracts) ? parsed.contracts.flatMap(asContract) : []),
      showUnreleased: parsed.showUnreleased === true,
    };
  } catch {
    return EMPTY;
  }
}

export function saveState(state: SavedState) {
  window.localStorage.setItem(
    KEY,
    JSON.stringify({
      ...state,
      contracts: keepActiveContracts(state.contracts),
    }),
  );
}

export function ownedKeys(owned: OwnedBlueprint[]): string[] {
  return owned.flatMap((item) => {
    const key = item.key || (item.name ? normalizeName(item.name) : "");
    return key ? [key] : [];
  });
}

function asOwned(value: unknown): OwnedBlueprint[] {
  if (!value || typeof value !== "object") return [];
  const item = value as Partial<OwnedBlueprint>;
  if (typeof item.name !== "string" || !item.name.trim()) return [];
  const source = item.source === "manual" || item.source === "sample" ? item.source : "log";
  return [
    {
      name: item.name,
      key: typeof item.key === "string" && item.key ? item.key : normalizeName(item.name),
      receivedAt: typeof item.receivedAt === "string" ? item.receivedAt : null,
      source,
    },
  ];
}

function asContract(value: unknown): AcceptedContract[] {
  if (!value || typeof value !== "object") return [];
  const item = value as Partial<AcceptedContract>;
  if (typeof item.id !== "string" || typeof item.title !== "string" || !item.title.trim()) return [];
  const source = item.source === "manual" || item.source === "sample" ? item.source : "log";
  const status = item.status === "complete" || item.status === "failed" ? item.status : "active";
  return [
    {
      id: item.id,
      title: item.title,
      acceptedAt: typeof item.acceptedAt === "string" ? item.acceptedAt : new Date().toISOString(),
      source,
      status,
      missionUuids: Array.isArray(item.missionUuids)
        ? item.missionUuids.filter((uuid): uuid is string => typeof uuid === "string")
        : [],
      logMissionId: typeof item.logMissionId === "string" ? item.logMissionId : null,
      duringParty: item.duringParty === true,
    },
  ];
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
