export type EmbedMode = "iframe" | "blocked";

export type LinkedToolTarget = {
  href: string;
  name: string;
};

const BLOCKED_HOSTS = new Set([
  "erkul.games",
  "www.erkul.games",
  "starcitizen.tools",
  "www.starcitizen.tools",
  "sc-trade.tools",
  "www.sc-trade.tools",
  "ccugame.app",
  "www.ccugame.app",
  "fleetyards.net",
  "www.fleetyards.net",
  "spviewer.eu",
  "www.spviewer.eu",
  "uexcorp.space",
  "www.uexcorp.space",
  "scmdb.net",
  "www.scmdb.net",
  "robertsspaceindustries.com",
  "www.robertsspaceindustries.com",
  "issue-council.robertsspaceindustries.com",
]);

export function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function hostOf(value: string): string | null {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function embedModeFor(url: string): EmbedMode {
  const host = hostOf(url);
  if (!host) return "blocked";
  if (BLOCKED_HOSTS.has(host)) return "blocked";
  return "iframe";
}

export function blockedEmbedHosts(): string[] {
  return [...BLOCKED_HOSTS].filter((host) => !host.startsWith("www.")).sort();
}

export function iframeAllowedHosts(): string[] {
  return [
    "finder.cstone.space",
    "hangar.link",
    "hardpoint.io",
    "maps.adi.sc",
    "redmonstergaming.com",
    "verseguide.com",
  ];
}

export function blockedEmbedSites(): { name: string; host: string }[] {
  return [
    { name: "Erkul", host: "erkul.games" },
    { name: "Star Citizen Wiki", host: "starcitizen.tools" },
    { name: "SC Trade Tools", host: "sc-trade.tools" },
    { name: "CCU Game", host: "ccugame.app" },
    { name: "FleetYards", host: "fleetyards.net" },
    { name: "SPViewer", host: "spviewer.eu" },
    { name: "UEX Corp", host: "uexcorp.space" },
    { name: "SCMDB", host: "scmdb.net" },
    { name: "RSI", host: "robertsspaceindustries.com" },
    { name: "RSI Issue Council", host: "issue-council.robertsspaceindustries.com" },
  ];
}
