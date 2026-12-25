export const FLIGHT_PANELS = [
  "vehicle",
  "velocity",
  "altitude",
  "heading",
  "hydrogen",
  "quantum",
  "vspeed",
  "gload",
  "controls",
  "power",
  "status",
] as const;

export const FOOT_PANELS = ["identity", "vitals", "environment", "status", "events"] as const;

export type FlightPanelId = (typeof FLIGHT_PANELS)[number];
export type FootPanelId = (typeof FOOT_PANELS)[number];

export type CockpitLayout = {
  hiddenFlight: FlightPanelId[];
  hiddenFoot: FootPanelId[];
  locked: boolean;
};

export const LAYOUT_KEY = "lodestar.cockpit.layout.v1";

export function defaultCockpitLayout(): CockpitLayout {
  return { hiddenFlight: [], hiddenFoot: [], locked: false };
}

export function parseCockpitLayout(raw: unknown): CockpitLayout {
  const fallback = defaultCockpitLayout();
  if (!raw || typeof raw !== "object") return fallback;
  const value = raw as Partial<CockpitLayout>;
  return {
    hiddenFlight: Array.isArray(value.hiddenFlight)
      ? value.hiddenFlight.filter((id): id is FlightPanelId => (FLIGHT_PANELS as readonly string[]).includes(id))
      : [],
    hiddenFoot: Array.isArray(value.hiddenFoot)
      ? value.hiddenFoot.filter((id): id is FootPanelId => (FOOT_PANELS as readonly string[]).includes(id))
      : [],
    locked: value.locked === true,
  };
}

export function toggleHidden<T extends string>(hidden: T[], id: T): T[] {
  return hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
}
