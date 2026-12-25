import snapshot from "@/data/alpha-5.0.json";
import { missionPay } from "@/lib/mission-pay";
import { displayTitle } from "@/lib/names";
import type { MissionDetail } from "@/lib/types";

type PatchSnapshot = { missions: MissionDetail[] };
const data = snapshot as PatchSnapshot;

export function reputationLadders() {
  const groups = new Map<string, MissionDetail[]>();
  for (const mission of data.missions) {
    if (!mission.released || mission.notForRelease) continue;
    const faction = mission.faction || mission.giver;
    if (!faction) continue;
    const list = groups.get(faction) ?? [];
    list.push(mission);
    groups.set(faction, list);
  }
  return [...groups.entries()]
    .map(([faction, missions]) => {
      const ranks = ["Rank 0", "Rank 1", "Rank 2", "Rank 3", "Rank 4", "Rank 5", "Rank 6"].map((rank) => ({
        rank,
        contracts: uniqueContracts(
          missions.filter((mission) => (mission.standing || "Rank 0") === rank),
        )
          .slice(0, 8)
          .map((mission) => {
            const pay = missionPay(mission);
            const minutes = pay.timeMinutes ?? mission.timeToCompleteMinutes;
            return {
              uuid: mission.uuid,
              title: displayTitle(mission.title),
              pay: pay.rewardMin,
              minutes: minutes == null ? null : Math.round(minutes),
              reputation: pay.reputation,
              blueprints: mission.blueprintNames.slice(0, 4),
            };
          }),
      }));
      return { faction, ranks: ranks.filter((rank) => rank.contracts.length > 0) };
    })
    .sort((a, b) => a.faction.localeCompare(b.faction));
}

function uniqueContracts(missions: MissionDetail[]): MissionDetail[] {
  const seen = new Set<string>();
  const unique: MissionDetail[] = [];
  for (const mission of missions) {
    const key = displayTitle(mission.title).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(mission);
  }
  return unique;
}
