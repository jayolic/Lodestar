import { applyLogEvents as applyContractEvents, dropSessionContracts } from "@/lib/contracts";
import { applyPartyEvents, EMPTY_PARTY } from "@/lib/party";
import { loadParty, saveParty } from "@/lib/party-store";
import { loadState, saveState, upsertOwned } from "@/lib/storage";
import type { LogEvent } from "@/lib/gamelog";
import type { AcceptedContract } from "@/lib/types";

export function resetLogSession() {
  const saved = loadState();
  saveParty(EMPTY_PARTY);
  saveState({
    ...saved,
    contracts: dropSessionContracts(saved.contracts),
  });
}

export function applyLogEvents(events: LogEvent[], source: AcceptedContract["source"] = "log") {
  const saved = loadState();
  const partyBefore = loadParty();
  saveParty(applyPartyEvents(partyBefore, events));
  let owned = saved.owned;

  for (const event of events) {
    if (event.type === "blueprint") {
      owned = upsertOwned(owned, event.name, source === "sample" ? "sample" : "log", event.at);
    }
  }

  saveState({
    ...saved,
    owned: owned.filter((item) => item.source !== "sample"),
    contracts: applyContractEvents(saved.contracts, events, source, partyBefore).filter((item) => item.source !== "sample"),
  });
}
