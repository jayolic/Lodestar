export type LogEvent =
  | { type: "contract_accepted"; title: string; at: string | null }
  | { type: "contract_complete"; title: string; at: string | null }
  | { type: "contract_failed"; title: string; at: string | null }
  | { type: "blueprint"; name: string; at: string | null };

const NOTIFICATION =
  /Added notification "((?:Contract Accepted|Contract Complete|Contract Failed|Received Blueprint):\s*.+?)"\s*(?:\[\d+\])?\s*to queue/i;

const TITLE =
  /^(Contract Accepted|Contract Complete|Contract Failed|Received Blueprint):\s*(.+?)\s*:\s*$/i;

export function parseGameLog(text: string): LogEvent[] {
  const events: LogEvent[] = [];
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    if (!line.includes("Added notification")) continue;
    if (line.includes("<UpdateNotificationItem>")) continue;

    const notification = line.match(NOTIFICATION);
    if (!notification) continue;

    const parsed = notification[1].match(TITLE);
    if (!parsed) continue;

    const kind = parsed[1].toLowerCase();
    const name = parsed[2].trim();
    if (!name) continue;
    const at = timestampOf(line);

    if (kind === "contract accepted") events.push({ type: "contract_accepted", title: name, at });
    else if (kind === "contract complete") events.push({ type: "contract_complete", title: name, at });
    else if (kind === "contract failed") events.push({ type: "contract_failed", title: name, at });
    else events.push({ type: "blueprint", name, at });
  }

  return events;
}

function timestampOf(line: string): string | null {
  const match = line.match(/^<([^>]+)>/);
  return match ? match[1] : null;
}
