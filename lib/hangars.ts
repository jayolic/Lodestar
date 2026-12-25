export const HANGAR_GUIDE = "https://starcitizen.tools/Guide:Executive_Hangars";
export const CONTESTED_GUIDE = "https://starcitizen.tools/Contested_Zones";
export const HANGAR_STATUS_PAGE = "https://exec.xyxyll.com/";
export const HANGAR_STATUS_SCRIPT = "https://exec.xyxyll.com/app.js";

/** Published community cycle, used only when the live tracker script cannot be read. */
export const FALLBACK_ANCHOR = "2026-12-23T19:49:17.924-04:00";
export const CYCLE_DRIFT_MS = 279;
export const DESIGN_ONLINE_MIN = 65;
export const DESIGN_OFFLINE_MIN = 120;

export type HangarShip = {
  name: string;
  chance: string;
  builds: string;
};

export const HANGAR_SHIPS: HangarShip[] = [
  { name: "Mirai Guardian MX", chance: "18.18%", builds: "Military" },
  { name: "RSI Meteor", chance: "18.18%", builds: "Military" },
  { name: "Drake Corsair", chance: "9.09%", builds: "Military, or stealth and industrial" },
  { name: "Drake Cutlass Black", chance: "9.09%", builds: "Military or stealth" },
  { name: "Anvil F7A Hornet Mk II", chance: "9.09%", builds: "Military or stealth" },
  { name: "Anvil F8C Lightning", chance: "9.09%", builds: "Military or stealth" },
  { name: "Origin M80", chance: "9.09%", builds: "Stealth" },
  { name: "RSI Scorpius", chance: "9.09%", builds: "Stealth" },
  { name: "Gatac Syulen", chance: "9.09%", builds: "Military or stealth" },
];

export const HANGAR_BOARDS = [
  { zone: "Checkmate", boards: "Boards 1, 2, and 3" },
  { zone: "Orbituary", boards: "Boards 4 and 7" },
  { zone: "Ruin Station", boards: "Boards 5 and 6" },
  { zone: "PYAM-SUPVISR-3-4 and PYAM-SUPVISR-3-5", boards: "Red supervisor keycards" },
];

export type HangarCycle = {
  anchorMs: number;
  cycleMs: number;
  openMs: number;
  closeMs: number;
};

export type HangarLight = "green" | "red" | "off";

export type HangarStatus = {
  state: "open" | "closed" | "unknown";
  access: "open" | "closed" | "unknown";
  green: number | null;
  red: number | null;
  lightColors: HangarLight[] | null;
  lights: string;
  nextChangeAt: string | null;
  opensAt: string | null;
  anchor: string | null;
  source: string;
  note: string;
};

export const HANGAR_ALERT_LEAD_MS = 5 * 60 * 1000;
export const HANGAR_ALERT_DISMISS_MS = 10 * 1000;

export function cycleFromAnchor(anchorIso: string): HangarCycle | null {
  const anchorMs = Date.parse(anchorIso);
  if (!Number.isFinite(anchorMs)) return null;
  const designOnline = DESIGN_ONLINE_MIN * 60 * 1000;
  const designCycle = (DESIGN_ONLINE_MIN + DESIGN_OFFLINE_MIN) * 60 * 1000;
  const cycleMs = designCycle + CYCLE_DRIFT_MS;
  const openMs = Math.round((cycleMs * designOnline) / designCycle);
  return { anchorMs, cycleMs, openMs, closeMs: cycleMs - openMs };
}

export function parseTrackerAnchor(script: string): string | null {
  const match = script.match(/INITIAL_OPEN_TIME\s*=\s*new Date\('([^']+)'\)/);
  return match?.[1] ?? null;
}

export function hangarLightColors(green: number, red: number): HangarLight[] {
  return Array.from({ length: 5 }, (_, index) => {
    if (index < green) return "green";
    if (index >= 5 - red) return "red";
    return "off";
  });
}

function lightLabel(timeInCycle: number, cycle: HangarCycle): { lights: string; access: "open" | "closed"; green: number; red: number } {
  if (timeInCycle < cycle.openMs) {
    const step = cycle.openMs / 65;
    const green = timeInCycle < step * 12 ? 5 : timeInCycle < step * 24 ? 4 : timeInCycle < step * 36 ? 3 : timeInCycle < step * 48 ? 2 : timeInCycle < step * 60 ? 1 : 0;
    if (green === 0) return { lights: "All five lights are off. The hangar is resetting.", access: "closed", green: 0, red: 0 };
    return {
      lights: `${green} green ${green === 1 ? "light" : "lights"}, no red lights.`,
      access: "open",
      green,
      red: 0,
    };
  }
  const closedFor = timeInCycle - cycle.openMs;
  const step = cycle.closeMs / 5;
  const green = closedFor < step ? 0 : closedFor < step * 2 ? 1 : closedFor < step * 3 ? 2 : closedFor < step * 4 ? 3 : 4;
  const red = 5 - green;
  return {
    lights: green === 0 ? "Five red lights. The hangar is charging." : `${green} green and ${red} red.`,
    access: "closed",
    green,
    red,
  };
}

export function hangarOpensAt(nowMs: number, anchorIso: string): string | null {
  const cycle = cycleFromAnchor(anchorIso);
  if (!cycle) return null;
  let elapsed = nowMs - cycle.anchorMs;
  if (elapsed < 0) elapsed = 0;
  const timeInCycle = elapsed % cycle.cycleMs;
  if (timeInCycle < cycle.openMs) return new Date(nowMs - timeInCycle).toISOString();
  return new Date(nowMs + (cycle.cycleMs - timeInCycle)).toISOString();
}

export function hangarAlertDue(nowMs: number, opensAt: string | null, access: HangarStatus["access"]): boolean {
  if (!opensAt || access === "unknown" || access === "open") return false;
  const opens = Date.parse(opensAt);
  if (!Number.isFinite(opens)) return false;
  const remaining = opens - nowMs;
  return remaining > 0 && remaining <= HANGAR_ALERT_LEAD_MS;
}

export function hangarStatusAt(nowMs: number, anchorIso: string, source: string): HangarStatus {
  const cycle = cycleFromAnchor(anchorIso);
  if (!cycle) {
    return {
      state: "unknown",
      access: "unknown",
      green: null,
      red: null,
      lightColors: null,
      lights: "The hangar lights are unknown.",
      nextChangeAt: null,
      opensAt: null,
      anchor: null,
      source,
      note: "The community timer could not be read. Check the five lights in the hangar.",
    };
  }
  let elapsed = nowMs - cycle.anchorMs;
  if (elapsed < 0) elapsed = 0;
  const timeInCycle = elapsed % cycle.cycleMs;
  const online = timeInCycle < cycle.openMs;
  const remaining = online ? cycle.openMs - timeInCycle : cycle.cycleMs - timeInCycle;
  const lights = lightLabel(timeInCycle, cycle);
  return {
    state: online ? "open" : "closed",
    access: lights.access,
    green: lights.green,
    red: lights.red,
    lightColors: hangarLightColors(lights.green, lights.red),
    lights: lights.lights,
    nextChangeAt: new Date(nowMs + remaining).toISOString(),
    opensAt: hangarOpensAt(nowMs, anchorIso),
    anchor: anchorIso,
    source,
    note: "This open or closed time comes from the community timer synced for Star Citizen 5.0.0-LIVE. The five lights in the hangar are the authority if they disagree.",
  };
}

export function unknownHangarStatus(reason: string): HangarStatus {
  return {
    state: "unknown",
    access: "unknown",
    green: null,
    red: null,
    lightColors: null,
    lights: "The hangar lights are unknown.",
    nextChangeAt: null,
    opensAt: null,
    anchor: null,
    source: HANGAR_STATUS_PAGE,
    note: reason,
  };
}
