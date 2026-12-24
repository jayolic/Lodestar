import { titlesMatch } from "@/lib/names";
import { loadState, saveState, upsertOwned } from "@/lib/storage";
import type { LogEvent } from "@/lib/gamelog";
import type { AcceptedContract } from "@/lib/types";

export function applyLogEvents(events: LogEvent[], source: AcceptedContract["source"] = "log") {
  const saved = loadState();
  let contracts = [...saved.contracts];
  let owned = saved.owned;

  for (const event of events) {
    if (event.type === "contract_accepted") {
      const existing = contracts.find((item) => item.status === "active" && titlesMatch(item.title, event.title));
      if (!existing) {
        contracts = [
          {
            id: crypto.randomUUID(),
            title: event.title,
            acceptedAt: event.at ?? new Date().toISOString(),
            source,
            status: "active",
            missionUuids: [],
          },
          ...contracts,
        ];
      }
    }
    if (event.type === "contract_complete" || event.type === "contract_failed") {
      contracts = contracts.map((item) =>
        item.status === "active" && titlesMatch(item.title, event.title)
          ? { ...item, status: event.type === "contract_complete" ? "complete" : "failed" }
          : item,
      );
    }
    if (event.type === "blueprint") {
      owned = upsertOwned(owned, event.name, source === "sample" ? "sample" : "log", event.at);
    }
  }

  saveState({ ...saved, owned, contracts: contracts.slice(0, 40) });
}
