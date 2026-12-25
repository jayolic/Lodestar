import snapshot from "@/data/alpha-5.0.json";
import { missionPay } from "@/lib/mission-pay";
import { displayTitle } from "@/lib/names";
import type { MissionDetail } from "@/lib/types";
import type { HaulStop } from "@/lib/companion-store";

type PatchSnapshot = { missions: MissionDetail[] };
const data = snapshot as PatchSnapshot;

export function listHaulingMissions(query = "") {
  const needle = query.trim().toLowerCase();
  const ranked = data.missions
    .filter((mission) => mission.missionType === "hauling" || mission.missionType === "hauling_solar" || mission.missionType === "delivery")
    .filter((mission) => mission.released && !mission.notForRelease)
    .filter((mission) => !needle || mission.title.toLowerCase().includes(needle) || (mission.giver ?? "").toLowerCase().includes(needle))
    .sort((a, b) => haulRank(a.missionType) - haulRank(b.missionType) || a.title.localeCompare(b.title));
  const seen = new Set<string>();
  const missions = [];
  for (const mission of ranked) {
    const title = displayTitle(mission.title);
    const key = `${title}|${mission.giver ?? ""}|${mission.missionType ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const pay = missionPay(mission);
    missions.push({
      uuid: mission.uuid,
      title,
      giver: mission.giver,
      type: mission.missionType,
      pickup: mission.locations[0]?.name ?? mission.systems[0] ?? mission.giver ?? "Pickup listed in contract",
      dropoff: mission.locations[1]?.name ?? mission.locations[0]?.name ?? "Drop-off listed in contract",
      pay: pay.rewardMin,
      minutes: pay.timeMinutes ?? mission.timeToCompleteMinutes,
    });
    if (missions.length >= 40) break;
  }
  return missions;
}

function haulRank(type: string | null): number {
  if (type === "hauling" || type === "hauling_solar") return 0;
  return 1;
}

export function loadOrder(hauls: HaulStop[], cargoScu: number): { haul: HaulStop; fits: boolean; remaining: number }[] {
  let remaining = Math.max(0, cargoScu);
  const open = hauls.filter((haul) => !haul.delivered);
  const ordered = [...open].sort((a, b) => a.dropoff.localeCompare(b.dropoff) || a.pickup.localeCompare(b.pickup));
  return ordered.map((haul) => {
    const fits = haul.scu <= remaining;
    if (fits) remaining -= haul.scu;
    return { haul, fits, remaining: Math.max(0, remaining) };
  });
}
