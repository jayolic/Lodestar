"use client";

import { useState } from "react";
import { OrgBrowser } from "@/components/org-browser";
import { Button } from "@/components/ui/button";
import { formatHelpCall, type PartyRoster } from "@/lib/party";
import type { AcceptedContract } from "@/lib/types";

const TABS = [
  ["party", "Party"],
  ["contracts", "Shared contracts"],
  ["help", "Help call"],
  ["org", "Org"],
] as const;

type SocialTab = (typeof TABS)[number][0];

export function SocialPanel({
  party,
  contracts,
  place,
  trackedContract,
  onSample,
}: {
  party: PartyRoster;
  contracts: AcceptedContract[];
  place: string | null;
  trackedContract: string | null;
  onSample: () => void;
}) {
  const [tab, setTab] = useState<SocialTab>("party");
  const [orgOpened, setOrgOpened] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const shared = contracts.filter((contract) => contract.duringParty);
  if (tab === "org" && !orgOpened) setOrgOpened(true);

  async function copyHelp() {
    const text = formatHelpCall(place, trackedContract);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard access can fail in a locked browser. The help text stays on this page for a manual copy.
    }
    setCopied(text);
  }

  return (
    <section className={tab === "org" ? "flex min-h-0 flex-1 flex-col gap-4" : "space-y-4"}>
      <div>
        <h2 className="text-sm font-medium">Social</h2>
        <p className="mt-1 text-sm leading-6 text-cyan-50/70">
          Party names and shared contracts stay on this computer. Lodestar reads them from this Game.log and does not
          send telemetry, location, ship state, or party data to other players. There is no Lodestar party server.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <Button key={id} size="xs" variant={tab === id ? "default" : "outline"} onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {tab === "party" ? (
        <div className="space-y-3">
          <p className="text-sm text-cyan-50/70">
            Who joined or left the current party. The list clears when the party disbands or a new Game.log session
            starts.
          </p>
          {party.members.length === 0 ? (
            <p className="text-sm text-cyan-50/55">No party members are listed for this session.</p>
          ) : (
            <ul className="space-y-2">
              {party.members.map((member) => (
                <li key={member.name} className="rounded-lg border border-cyan-400/15 bg-black/20 px-3 py-2 text-sm">
                  <div>{member.name}</div>
                  {member.idOnly ? (
                    <div className="text-xs text-amber-100/80">Known only by a game id. Game.log has not shown a handle yet.</div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {party.notes.length > 0 ? (
            <ul className="space-y-1 text-xs text-cyan-50/60">
              {party.notes
                .slice()
                .reverse()
                .map((note, index) => (
                  <li key={`${note.kind}-${note.name ?? "party"}-${note.at ?? index}`}>
                    {note.kind === "disbanded"
                      ? "Party disbanded"
                      : `${note.name} ${note.kind === "joined" ? "joined" : "left"}${note.idOnly ? " (game id only)" : ""}`}
                  </li>
                ))}
            </ul>
          ) : null}
          <Button size="xs" variant="outline" onClick={onSample}>
            Load sample party session
          </Button>
        </div>
      ) : null}

      {tab === "contracts" ? (
        <div className="space-y-3">
          <p className="text-sm text-cyan-50/70">
            Contracts accepted while this party was active, from the same accept notices Lodestar already reads. Lodestar
            does not accept a shared contract for you.
          </p>
          {shared.length === 0 ? (
            <p className="text-sm text-cyan-50/55">No contract was accepted while a party was active.</p>
          ) : (
            <ul className="space-y-2">
              {shared.map((contract) => (
                <li key={contract.id} className="rounded-lg border border-cyan-400/15 bg-black/20 px-3 py-2 text-sm">
                  <div>{contract.title}</div>
                  <div className="text-xs text-cyan-50/55">
                    {contract.status === "active" ? "Accepted during the party" : contract.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {tab === "help" ? (
        <div className="space-y-3">
          <p className="text-sm text-cyan-50/70">
            Copies your own place from this computer and the contract Lodestar is tracking, so you can paste that
            yourself. Lodestar does not upload the help call or post it to Discord.
          </p>
          <pre className="whitespace-pre-wrap rounded-lg border border-cyan-400/15 bg-black/20 px-3 py-2 text-sm">
            {formatHelpCall(place, trackedContract)}
          </pre>
          <Button size="xs" onClick={() => void copyHelp()}>
            Copy help call
          </Button>
          {copied ? <p className="text-xs text-cyan-50/60">Copied. Paste it into Discord yourself.</p> : null}
        </div>
      ) : null}

      {orgOpened ? (
        <div className={tab === "org" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
          <OrgBrowser />
        </div>
      ) : null}
    </section>
  );
}
