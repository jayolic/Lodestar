import { applyLogEvents as applyContractEvents } from "@/lib/contracts";
import { loadState, saveState, upsertOwned } from "@/lib/storage";
import type { LogEvent } from "@/lib/gamelog";
import type { AcceptedContract } from "@/lib/types";

export function applyLogEvents(events: LogEvent[], source: AcceptedContract["source"] = "log") {
  const saved = loadState();
  let owned = saved.owned;

  for (const event of events) {
    if (event.type === "blueprint") {
      owned = upsertOwned(owned, event.name, source === "sample" ? "sample" : "log", event.at);
    }
  }

  saveState({
    ...saved,
    owned: owned.filter((item) => item.source !== "sample"),
    contracts: applyContractEvents(saved.contracts, events, source).filter((item) => item.source !== "sample"),
  });
}
