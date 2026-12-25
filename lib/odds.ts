import { normalizeName } from "@/lib/names";
import type { BlueprintPool } from "@/lib/types";

export type ItemOdds = {
  uuid: string;
  name: string;
  owned: boolean;
  /** Chance this completion awards this blueprint, given what you already own. */
  chance: number;
};

export type PoolOdds = {
  poolUuid: string;
  rollChance: number;
  itemCount: number;
  ownedCount: number;
  missingCount: number;
  /** Chance the pool awards a blueprint you do not own yet. */
  anyNewChance: number;
  items: ItemOdds[];
};

export type MissionOdds = {
  pools: PoolOdds[];
  /** Expected number of new blueprints from one completion. */
  expectedNew: number;
  /** Chance at least one pool awards a blueprint you do not own. Independent pools. */
  anyNewChance: number;
  missingCount: number;
};

function ownedSet(ownedKeys: Iterable<string>): Set<string> {
  return new Set(ownedKeys);
}

export function poolOdds(pool: BlueprintPool, ownedKeys: Iterable<string>): PoolOdds {
  const owned = ownedSet(ownedKeys);
  const uniqueItems = uniquePoolItems(pool.items);
  const missing = uniqueItems.filter((item) => !owned.has(normalizeName(item.name)));
  const rollChance = clampChance(pool.dropChance);
  const perMissing = missing.length > 0 ? rollChance / missing.length : 0;

  return {
    poolUuid: pool.poolUuid,
    rollChance,
    itemCount: uniqueItems.length,
    ownedCount: uniqueItems.length - missing.length,
    missingCount: missing.length,
    anyNewChance: missing.length > 0 ? rollChance : 0,
    items: uniqueItems.map((item) => {
      const isOwned = owned.has(normalizeName(item.name));
      return {
        uuid: item.uuid,
        name: item.name,
        owned: isOwned,
        chance: isOwned ? 0 : perMissing,
      };
    }),
  };
}

function uniquePoolItems(items: BlueprintPool["items"]): BlueprintPool["items"] {
  const seen = new Set<string>();
  const unique: BlueprintPool["items"] = [];
  for (const item of items) {
    const key = normalizeName(item.name) || item.uuid;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export function missionOdds(pools: BlueprintPool[], ownedKeys: Iterable<string>): MissionOdds {
  const scored = pools.map((pool) => poolOdds(pool, ownedKeys));
  const expectedNew = scored.reduce((sum, pool) => sum + pool.anyNewChance, 0);
  const noneNew = scored.reduce((product, pool) => product * (1 - pool.anyNewChance), 1);
  const missing = new Set<string>();
  for (const pool of scored) {
    for (const item of pool.items) {
      if (!item.owned) missing.add(item.uuid);
    }
  }

  return {
    pools: scored,
    expectedNew,
    anyNewChance: pools.length === 0 ? 0 : 1 - noneNew,
    missingCount: missing.size,
  };
}

export function formatChance(chance: number): string {
  if (chance <= 0) return "0%";
  if (chance >= 0.999) return "100%";
  const percent = chance * 100;
  if (percent >= 10) return `${percent.toFixed(0)}%`;
  if (percent >= 1) return `${percent.toFixed(1)}%`;
  return `${percent.toFixed(2)}%`;
}

function clampChance(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
