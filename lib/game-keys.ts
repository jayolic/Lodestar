const KEY = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|SPACE|TAB|ENTER|SHIFT|CTRL|ALT|UP|DOWN|LEFT|RIGHT)$/;

export const COCKPIT_CONTROLS = [
  { id: "gear", label: "Landing gear" },
  { id: "lights", label: "Lights" },
  { id: "quantum", label: "Quantum drive" },
  { id: "scan", label: "Scan" },
  { id: "mining", label: "Mining laser" },
  { id: "flightReady", label: "Flight ready" },
  { id: "vtol", label: "VTOL" },
  { id: "decoy", label: "Decoy" },
  { id: "power", label: "Power" },
  { id: "weapons", label: "Weapons" },
  { id: "shields", label: "Shields" },
  { id: "engines", label: "Engines" },
] as const;

export type CockpitControlId = (typeof COCKPIT_CONTROLS)[number]["id"];

export function normalizeGameKey(value: string): string | null {
  const key = value.trim().toUpperCase().replace(/\s+/g, "");
  return KEY.test(key) ? key : null;
}

export function isCockpitControl(value: string): value is CockpitControlId {
  return COCKPIT_CONTROLS.some((control) => control.id === value);
}
