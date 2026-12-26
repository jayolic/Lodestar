import { titlesMatch } from "@/lib/names";
import { applyPartyEvent, EMPTY_PARTY, partyIsActive, type PartyRoster } from "@/lib/party";
import type { LogEvent } from "@/lib/gamelog";
import type { AcceptedContract } from "@/lib/types";

const CONTRACT_CAP = 40;

export function applyLogEvents(
  contracts: AcceptedContract[],
  events: LogEvent[],
  source: AcceptedContract["source"],
  party: PartyRoster = EMPTY_PARTY,
): AcceptedContract[] {
  let next = [...contracts];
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
  const status = event.type === "contract_complete" ? "complete" : "failed";

  if (event.missionId) {
    return contracts.map((item) =>
      item.status === "active" && item.logMissionId === event.missionId ? { ...item, status } : item,
    );
  }

  let closed = false;
  const next = [...contracts];
  for (let index = next.length - 1; index >= 0; index -= 1) {
    const item = next[index];
    if (!item || item.status !== "active") continue;
    if (!titlesMatch(item.title, event.title)) continue;
    if (source === "sample" && item.source !== "sample") continue;
    next[index] = { ...item, status };
    closed = true;
    break;
  }
  return closed ? next : contracts;
}

function trimContracts(contracts: AcceptedContract[]): AcceptedContract[] {
  if (contracts.length <= CONTRACT_CAP) return contracts;
  const next = [...contracts];
  while (next.length > CONTRACT_CAP) {
    let drop = -1;
    for (let index = next.length - 1; index >= 0; index -= 1) {
      if (next[index]?.status !== "active") {
        drop = index;
        break;
      }
    }
    if (drop === -1) drop = next.length - 1;
    next.splice(drop, 1);
  }
  return next;
}
