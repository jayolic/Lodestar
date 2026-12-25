import type { LogEvent } from "@/lib/gamelog";

export type PartyMember = {
  name: string;
  idOnly: boolean;
  joinedAt: string | null;
};

export type PartyNote = {
  kind: "joined" | "left" | "disbanded";
  name: string | null;
  idOnly: boolean;
  at: string | null;
};

export type PartyRoster = {
  active: boolean;
  members: PartyMember[];
  notes: PartyNote[];
};

export const EMPTY_PARTY: PartyRoster = { active: false, members: [], notes: [] };

const NOTE_CAP = 40;

export function isGameId(name: string): boolean {
  return /^\d{5,}$/.test(name.trim());
}

export function applyPartyEvents(roster: PartyRoster, events: LogEvent[]): PartyRoster {
  let next = roster;
  for (const event of events) {
    next = applyPartyEvent(next, event);
  }
  return next;
}

export function applyPartyEvent(roster: PartyRoster, event: LogEvent): PartyRoster {
  if (event.type === "party_joined") {
    const name = event.name.trim();
    if (!name) return roster;
    const idOnly = isGameId(name);
    const members = roster.members.some((member) => member.name.toLowerCase() === name.toLowerCase())
      ? roster.members
      : [...roster.members, { name, idOnly, joinedAt: event.at }];
    return {
      active: true,
      members,
      notes: pushNote(roster.notes, { kind: "joined", name, idOnly, at: event.at }),
    };
  }

  if (event.type === "party_left") {
    const name = event.name.trim();
    if (!name) return roster;
    const idOnly = isGameId(name);
    return {
      active: roster.active,
      members: roster.members.filter((member) => member.name.toLowerCase() !== name.toLowerCase()),
      notes: pushNote(roster.notes, { kind: "left", name, idOnly, at: event.at }),
    };
  }

  if (event.type === "party_disbanded") {
    return {
      active: false,
      members: [],
      notes: pushNote([], { kind: "disbanded", name: null, idOnly: false, at: event.at }),
    };
  }

  return roster;
}

export function partyIsActive(roster: PartyRoster): boolean {
  return roster.active && roster.members.length > 0;
}

export function formatHelpCall(place: string | null, contract: string | null): string {
  const lines = ["Need help"];
  lines.push(`Place: ${place?.trim() || "not known yet"}`);
  lines.push(`Contract: ${contract?.trim() || "none tracked"}`);
  return lines.join("\n");
}

function pushNote(notes: PartyNote[], note: PartyNote): PartyNote[] {
  const next = [...notes, note];
  return next.length > NOTE_CAP ? next.slice(next.length - NOTE_CAP) : next;
}
