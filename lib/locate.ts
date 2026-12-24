import { normalizeName } from "@/lib/names";
import type { MapBody, StarSystemId } from "@/lib/types";

export type PlayerFix = {
  raw: string;
  label: string;
  system: StarSystemId | null;
  at: string | null;
  source: "log" | "telemetry";
};

const SYSTEMS: StarSystemId[] = ["stanton", "pyro", "nyx"];

const ALIASES: { match: RegExp; body: string; label: string; system: StarSystemId }[] = [
  { match: /\bstanton\s*1\b|\bhurston\b|\blorville\b/, body: "Hurston", label: "Hurston", system: "stanton" },
  { match: /\bstanton\s*2\b|\bcrusader\b|\borison\b/, body: "Crusader", label: "Crusader", system: "stanton" },
  { match: /\bstanton\s*3\b|\barc\s*corp\b|\barea\s*18\b/, body: "ArcCorp", label: "ArcCorp", system: "stanton" },
  { match: /\bstanton\s*4\b|\bmicrotech\b|\bnew\s*babbage\b/, body: "microTech", label: "microTech", system: "stanton" },
  { match: /\bstanton\s*2a\b|\bcellin\b/, body: "Cellin", label: "Cellin", system: "stanton" },
  { match: /\bstanton\s*2b\b|\bdaymar\b/, body: "Daymar", label: "Daymar", system: "stanton" },
  { match: /\bstanton\s*2c\b|\byela\b/, body: "Yela", label: "Yela", system: "stanton" },
  { match: /\brr hur leo\b|\beverus\b/, body: "Everus Harbor", label: "Everus Harbor", system: "stanton" },
  { match: /\brr cru leo\b|\bseraphim\b/, body: "Seraphim Station", label: "Seraphim Station", system: "stanton" },
  { match: /\brr arc leo\b|\bbaijini\b/, body: "Baijini Point", label: "Baijini Point", system: "stanton" },
  { match: /\brr mic leo\b|\bport tressler\b/, body: "Port Tressler", label: "Port Tressler", system: "stanton" },
  { match: /\bgrim\s*hex\b/, body: "Grim HEX", label: "Grim HEX", system: "stanton" },
  { match: /\bkareah\b/, body: "Security Post Kareah", label: "Security Post Kareah", system: "stanton" },
];

const PLACE_LABELS: { match: RegExp; label: string }[] = [
  { match: /\bnew\s*babbage\b/, label: "New Babbage" },
  { match: /\blorville\b/, label: "Lorville" },
  { match: /\borison\b/, label: "Orison" },
  { match: /\barea\s*18\b/, label: "Area18" },
];

export function latestPlayerFix(text: string): PlayerFix | null {
  let here: PlayerFix | null = null;
  let pending: PlayerFix | null = null;

  for (const line of text.split(/\r?\n/)) {
    const at = timestampOf(line);
    const zone = line.match(/Player entered zone\s+(\S+)/i);
    if (zone?.[1]) {
      here = fixFrom(zone[1], at, "log");
      continue;
    }

    const inventory = line.match(/requested inventory for Location\[([^\]]+)\]/i);
    if (inventory?.[1]) {
      here = fixFrom(inventory[1], at, "log");
      continue;
    }

    const jurisdiction = line.match(/Added notification "Entered ([^"]+?) Jurisdiction/i);
    if (jurisdiction?.[1]) {
      here = fixFrom(jurisdiction[1], at, "log");
      continue;
    }

    const transition = line.match(/Transitioning from zone\s+\S+\s+in\s+\S+\s+to zone\s+(\S+)\s+in\s+(\S+)/i);
    if (transition?.[1]) {
      here = fixFrom(`${transition[2] ?? ""} ${transition[1]}`, at, "log");
      continue;
    }

    const route = line.match(/Projected Start Location is\s+(.+?)\s+for route to destination\s+(\S+)/i);
    if (route?.[1]) {
      here = fixFrom(route[1], at, "log");
      if (route[2]) pending = fixFrom(route[2], at, "log");
      continue;
    }

    const quantum = line.match(/Player has selected point\s+(\S+)\s+as their destination/i);
    if (quantum?.[1]) {
      pending = fixFrom(quantum[1], at, "log");
      continue;
    }

    if (/Quantum Drive has arrived at final destination/i.test(line) && pending) {
      here = { ...pending, at: at ?? pending.at };
      pending = null;
      continue;
    }

    const jump = line.match(/\bin zone\s+([A-Za-z0-9_]+)/i);
    if (jump?.[1] && /Jump Drive State Changed/i.test(line)) {
      here = fixFrom(jump[1], at, "log");
    }
  }

  return here;
}

export function fixFromTelemetry(location: string, at: string | null): PlayerFix {
  const parts = location
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
  const raw = parts.join(" ");
  const fix = fixFrom(raw || location, at, "telemetry");
  const specific = parts.at(-1);
  return specific ? { ...fix, label: specific } : fix;
}

export function resolvePlayerBody(bodies: MapBody[], fix: PlayerFix | null): MapBody | null {
  if (!fix) return null;
  const pool = fix.system ? bodies.filter((body) => body.system === fix.system) : bodies;
  const haystack = normalizeName(`${fix.raw} ${fix.label}`);

  let best: MapBody | null = null;
  let bestScore = 0;
  for (const body of pool) {
    const name = normalizeName(body.name);
    if (name.length < 3) continue;
    if (!containsName(haystack, name)) continue;
    const score = (body.type === "Star" ? 0 : 1000) + name.length;
    if (score > bestScore) {
      best = body;
      bestScore = score;
    }
  }
  if (best) return best;

  const alias = ALIASES.find((item) => item.match.test(haystack));
  if (!alias) return null;
  return pool.find((body) => body.name === alias.body) ?? bodies.find((body) => body.name === alias.body) ?? null;
}

function fixFrom(raw: string, at: string | null, source: PlayerFix["source"]): PlayerFix {
  const cleaned = raw.replace(/^LOC_/i, "").replace(/_LOC$/i, "").replace(/_/g, " ").trim();
  const haystack = normalizeName(cleaned);
  const system = SYSTEMS.find((name) => haystack.includes(name)) ?? aliasSystem(haystack);
  const place = PLACE_LABELS.find((item) => item.match.test(haystack));
  const alias = ALIASES.find((item) => item.match.test(haystack));
  return {
    raw: cleaned,
    label: place?.label ?? alias?.label ?? titleCase(cleaned),
    system,
    at,
    source,
  };
}

function aliasSystem(haystack: string): StarSystemId | null {
  return ALIASES.find((item) => item.match.test(haystack))?.system ?? null;
}

function containsName(haystack: string, name: string): boolean {
  return haystack === name || haystack.startsWith(`${name} `) || haystack.endsWith(` ${name}`) || haystack.includes(` ${name} `);
}

function titleCase(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function timestampOf(line: string): string | null {
  const match = line.match(/^<([^>]+)>/);
  return match ? match[1] : null;
}
