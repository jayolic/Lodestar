import snapshot from "@/data/mission-pay-5.0.json";
import type { MissionDetail, MissionSummary } from "@/lib/types";

type PayRow = {
  title: string | null;
  debugName: string | null;
  rewardMin: number | null;
  rewardMax: number | null;
  timeMinutes: number | null;
  reputation: number | null;
  standing: string | null;
  faction: string | null;
};

const rows = normalizePay((snapshot as unknown as { missions: Record<string, RawPayRow> }).missions);
const byTitle = new Map<string, PayRow>();
for (const row of Object.values(rows)) {
  if (row.title) byTitle.set(row.title.toLowerCase(), row);
}

type RawPayRow = Omit<PayRow, "reputation"> & { reputation: number | { amount?: number | null }[] | null };

function normalizePay(source: Record<string, RawPayRow>): Record<string, PayRow> {
  const next: Record<string, PayRow> = {};
  for (const [key, row] of Object.entries(source)) {
    next[key] = { ...row, reputation: reputationAmount(row.reputation) };
  }
  return next;
}

function reputationAmount(value: RawPayRow["reputation"]): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!Array.isArray(value)) return null;
  const amounts = value.map((entry) => entry.amount).filter((amount): amount is number => typeof amount === "number" && amount > 0);
  return amounts[0] ?? null;
}

export function missionPay(mission: Pick<MissionSummary, "title" | "debugName" | "rewardMin" | "rewardMax" | "reputation"> & { timeToCompleteMinutes?: number | null }) {
  const wiki = (mission.debugName && rows[mission.debugName]) || byTitle.get(mission.title.toLowerCase()) || null;
  const rewardMin = mission.rewardMin ?? wiki?.rewardMin ?? null;
  const rewardMax = mission.rewardMax && mission.rewardMax > 0 ? mission.rewardMax : wiki?.rewardMax && wiki.rewardMax > 0 ? wiki.rewardMax : null;
  return {
    rewardMin: rewardMin && rewardMin > 0 ? rewardMin : null,
    rewardMax,
    timeMinutes: mission.timeToCompleteMinutes ?? wiki?.timeMinutes ?? null,
    reputation: mission.reputation ?? wiki?.reputation ?? null,
  };
}

export function withMissionPay<T extends MissionDetail>(mission: T): T {
  const pay = missionPay(mission);
  return {
    ...mission,
    rewardMin: pay.rewardMin,
    rewardMax: pay.rewardMax,
    timeToCompleteMinutes: pay.timeMinutes ?? mission.timeToCompleteMinutes,
    reputation: pay.reputation ?? mission.reputation,
  };
}
