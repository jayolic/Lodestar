import { EMPTY_PARTY, type PartyNote, type PartyRoster } from "@/lib/party";

const KEY = "lodestar.party.v1";

export function loadParty(): PartyRoster {
  if (typeof window === "undefined") return EMPTY_PARTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY_PARTY;
    const parsed = JSON.parse(raw) as Partial<PartyRoster>;
    return {
      active: parsed.active === true,
      members: Array.isArray(parsed.members) ? parsed.members.flatMap(asMember) : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes.flatMap(asNote) : [],
    };
  } catch {
    return EMPTY_PARTY;
  }
}

export function saveParty(roster: PartyRoster) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(roster));
}

export function clearParty(): PartyRoster {
  saveParty(EMPTY_PARTY);
  return EMPTY_PARTY;
}

function asMember(value: unknown): PartyRoster["members"] {
  if (!value || typeof value !== "object") return [];
  const item = value as { name?: unknown; idOnly?: unknown; joinedAt?: unknown };
  if (typeof item.name !== "string" || !item.name.trim()) return [];
  return [
    {
      name: item.name,
      idOnly: item.idOnly === true,
      joinedAt: typeof item.joinedAt === "string" ? item.joinedAt : null,
    },
  ];
}

function asNote(value: unknown): PartyNote[] {
  if (!value || typeof value !== "object") return [];
  const item = value as Partial<PartyNote>;
  if (item.kind !== "joined" && item.kind !== "left" && item.kind !== "disbanded") return [];
  return [
    {
      kind: item.kind,
      name: typeof item.name === "string" ? item.name : null,
      idOnly: item.idOnly === true,
      at: typeof item.at === "string" ? item.at : null,
    },
  ];
}
