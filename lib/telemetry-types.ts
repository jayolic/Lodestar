export type DamageNote = {
  at: string;
  text: string;
};

export type PowerSystem = {
  id: string;
  on: boolean;
};

export type TelemetrySnapshot = {
  connected: boolean;
  localOnly: boolean;
  error: string | null;
  updatedAt: string | null;
  gameState: string | null;
  player: string | null;
  location: string | null;
  jurisdiction: string | null;
  crimeStat: number | null;
  health: number | null;
  oxygen: number | null;
  trackedContract: string | null;
  trackedObjective: string | null;
  vehicle: string | null;
  vehicleClass: string | null;
  vehicleManufacturer: string | null;
  vehicleType: string | null;
  speed: number | null;
  shield: number | null;
  shieldFaces: number[];
  hull: number | null;
  hitWarning: string | null;
  damageNotes: DamageNote[];
  quantum: string | null;
  quantumDestination: string | null;
  landed: boolean | null;
  hydrogenFuel: number | null;
  quantumFuel: number | null;
  power: PowerSystem[] | null;
  passphraseRequired: true;
  cargoAvailable: false;
  damageEventsAvailable: false;
  powerDistributionAvailable: false;
};

export function emptyTelemetry(overrides: Partial<TelemetrySnapshot> = {}): TelemetrySnapshot {
  return {
    connected: false,
    localOnly: true,
    error: null,
    updatedAt: null,
    gameState: null,
    player: null,
    location: null,
    jurisdiction: null,
    crimeStat: null,
    health: null,
    oxygen: null,
    trackedContract: null,
    trackedObjective: null,
    vehicle: null,
    vehicleClass: null,
    vehicleManufacturer: null,
    vehicleType: null,
    speed: null,
    shield: null,
    shieldFaces: [],
    hull: null,
    hitWarning: null,
    damageNotes: [],
    quantum: null,
    quantumDestination: null,
    landed: null,
    hydrogenFuel: null,
    quantumFuel: null,
    power: null,
    passphraseRequired: true,
    cargoAvailable: false,
    damageEventsAvailable: false,
    powerDistributionAvailable: false,
    ...overrides,
  };
}
