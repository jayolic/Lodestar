import { titlesMatch } from "@/lib/names";
import { applyPartyEvent, EMPTY_PARTY, partyIsActive, type PartyRoster } from "@/lib/party";
import type { LogEvent } from "@/lib/gamelog";
import type { AcceptedContract } from "@/lib/types";

const CONTRACT_CAP = 40;

export function keepActiveContracts(contracts: AcceptedContract[]): AcceptedContract[] {
  return contracts.filter((item) => item.status === "active");
}

/** Drop log and sample contracts from a finished Game.log session. Manual pins stay. */
export function dropSessionContracts(contracts: AcceptedContract[]): AcceptedContract[] {
  return keepActiveContracts(contracts).filter((item) => item.source === "manual");
}

export function applyLogEvents(
  contracts: AcceptedContract[],
  events: LogEvent[],
  source: AcceptedContract["source"],
  party: PartyRoster = EMPTY_PARTY,
): AcceptedContract[] {
  let next = keepActiveContracts(contracts);
  let roster = party;

  for (const event of events) {
    roster = applyPartyEvent(roster, event);
    if (event.type === "contract_accepted") {
      if (alreadyTracked(next, event)) continue;
      next = [
        {
          id: crypto.randomUUID(),
          title: event.title,
          acceptedAt: event.at ?? new Date().toISOString(),
          source,
          status: "active",
          missionUuids: [],
          logMissionId: event.missionId,
          duringParty: partyIsActive(roster),
        },
        ...next,
      ];
      continue;
    }

    if (event.type === "contract_complete" || event.type === "contract_failed") {
      next = closeMatchingContract(next, event, source);
    }
  }

  return trimContracts(next);
}

function alreadyTracked(
  contracts: AcceptedContract[],
  event: Extract<LogEvent, { type: "contract_accepted" }>,
): boolean {
  if (event.missionId) {
    return contracts.some((item) => item.logMissionId === event.missionId);
  }
  return contracts.some((item) => item.status === "active" && titlesMatch(item.title, event.title));
}

function closeMatchingContract(
  contracts: AcceptedContract[],
  event: Extract<LogEvent, { type: "contract_complete" | "contract_failed" }>,
  source: AcceptedContract["source"],
): AcceptedContract[] {
  if (event.missionId) {
    return contracts.filter((item) => !(item.status === "active" && item.logMissionId === event.missionId));
  }

  const next = [...contracts];
  for (let index = next.length - 1; index >= 0; index -= 1) {
    const item = next[index];
    if (!item || item.status !== "active") continue;
    if (!titlesMatch(item.title, event.title)) continue;
    if (source === "sample" && item.source !== "sample") continue;
    next.splice(index, 1);
    return next;
  }
  return contracts;
}

function trimContracts(contracts: AcceptedContract[]): AcceptedContract[] {
  if (contracts.length <= CONTRACT_CAP) return contracts;
  return contracts.slice(0, CONTRACT_CAP);
}
