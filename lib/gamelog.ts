export type LogEvent =
  | { type: "contract_accepted"; title: string; at: string | null; missionId: string | null }
  | { type: "contract_complete"; title: string; at: string | null; missionId: string | null }
  | { type: "contract_failed"; title: string; at: string | null; missionId: string | null }
  | { type: "blueprint"; name: string; at: string | null }
  | { type: "party_joined"; name: string; at: string | null }
  | { type: "party_left"; name: string; at: string | null }
  | { type: "party_disbanded"; at: string | null };

const MISSION_ID = /MissionId:\s*\[([0-9a-fA-F-]{36})\]/;
const NULL_MISSION_ID = "00000000-0000-0000-0000-000000000000";

const NOTIFICATION =
  /Added notification "((?:Contract Accepted|Contract Complete|Contract Failed|Received Blueprint):\s*.+?)"\s*(?:\[\d+\])?\s*to queue/i;

const TITLE =
  /^(Contract Accepted|Contract Complete|Contract Failed|Received Blueprint):\s*(.+?)\s*:\s*$/i;

const PARTY_NAME = "([A-Za-z0-9_\\-]{2,64})";
const JOIN_TEXT = new RegExp(`${PARTY_NAME} has joined the party\\.?`, "i");
const LEFT_TEXT = new RegExp(`${PARTY_NAME} has left the party\\.?`, "i");
const JOIN_NOTIF = /Added notification "(?:New Member Joined|Member Joined):\s*([^"]+)"/i;
const LEFT_NOTIF = /Added notification "(?:Member Left|Member departed):\s*([^"]+)"/i;
const JOIN_HEADER = /Added notification "(?:New Member Joined|Member Joined)"/i;
const LEFT_HEADER = /Added notification "(?:Member Left|Member departed)"/i;
const DISBAND = /Added notification "Party Disbanded/i;

export function parseGameLog(text: string): LogEvent[] {
  const events: LogEvent[] = [];
  const lines = text.split(/\r?\n/);
  let pending: "join" | "left" | null = null;

  for (const line of lines) {
    if (line.includes("<UpdateNotificationItem>")) continue;
    const at = timestampOf(line);

    if (DISBAND.test(line) && line.includes("to queue")) {
      events.push({ type: "party_disbanded", at });
      pending = null;
      continue;
    }

    const party = partyEventFromLine(line, at, pending);
    if (party) {
      events.push(party.event);
      pending = party.pending;
      continue;
    }
    if (JOIN_HEADER.test(line) && line.includes("to queue") && !JOIN_NOTIF.test(line)) {
      pending = "join";
      continue;
    }
    if (LEFT_HEADER.test(line) && line.includes("to queue") && !LEFT_NOTIF.test(line)) {
      pending = "left";
      continue;
    }

    if (!line.includes("Added notification")) {
      pending = null;
      continue;
    }
    if (!line.includes("to queue")) continue;

    const notification = line.match(NOTIFICATION);
    if (!notification) continue;

    const parsed = notification[1].match(TITLE);
    if (!parsed) continue;

    const kind = parsed[1].toLowerCase();
    const name = parsed[2].trim();
    if (!name) continue;
    const missionId = missionIdOf(line);

    if (kind === "contract accepted") events.push({ type: "contract_accepted", title: name, at, missionId });
    else if (kind === "contract complete") events.push({ type: "contract_complete", title: name, at, missionId });
    else if (kind === "contract failed") events.push({ type: "contract_failed", title: name, at, missionId });
    else events.push({ type: "blueprint", name, at });
    pending = null;
  }

  return dedupeParty(events);
}

function partyEventFromLine(
  line: string,
  at: string | null,
  pending: "join" | "left" | null,
): { event: LogEvent; pending: null } | null {
  const joinedName = cleanPartyName(line.match(JOIN_NOTIF)?.[1] ?? line.match(JOIN_TEXT)?.[1] ?? null);
  if (joinedName && (line.includes("to queue") || pending === "join" || JOIN_TEXT.test(line))) {
    if (line.includes("Added notification") && !line.includes("to queue")) return null;
    return { event: { type: "party_joined", name: joinedName, at }, pending: null };
  }

  const leftName = cleanPartyName(line.match(LEFT_NOTIF)?.[1] ?? line.match(LEFT_TEXT)?.[1] ?? null);
  if (leftName && (line.includes("to queue") || pending === "left" || LEFT_TEXT.test(line))) {
    if (line.includes("Added notification") && !line.includes("to queue")) return null;
    return { event: { type: "party_left", name: leftName, at }, pending: null };
  }

  if (pending === "join") {
    const loose = cleanPartyName(line.replace(/^<[^>]+>\s*/, "").replace(/\.$/, ""));
    if (loose && !line.includes("Added notification")) {
      return { event: { type: "party_joined", name: loose, at }, pending: null };
    }
  }
  if (pending === "left") {
    const loose = cleanPartyName(line.replace(/^<[^>]+>\s*/, "").replace(/\.$/, ""));
    if (loose && !line.includes("Added notification")) {
      return { event: { type: "party_left", name: loose, at }, pending: null };
    }
  }
  return null;
}

function cleanPartyName(value: string | null): string | null {
  if (!value) return null;
  const name = value.replace(/:\s*$/, "").trim();
  if (!name || /channel|party|member/i.test(name)) return null;
  if (!/^[A-Za-z0-9_\-]{2,64}$/.test(name)) return null;
  return name;
}

function dedupeParty(events: LogEvent[]): LogEvent[] {
  const next: LogEvent[] = [];
  for (const event of events) {
    const prev = next[next.length - 1];
    if (
      prev &&
      (event.type === "party_joined" || event.type === "party_left") &&
      prev.type === event.type &&
      "name" in prev &&
      prev.name === event.name
    ) {
      continue;
    }
    next.push(event);
  }
  return next;
}

function timestampOf(line: string): string | null {
  const match = line.match(/^<([^>]+)>/);
  return match ? match[1] : null;
}

function missionIdOf(line: string): string | null {
  const match = line.match(MISSION_ID);
  const value = match?.[1]?.toLowerCase() ?? null;
  if (!value || value === NULL_MISSION_ID) return null;
  return value;
}
