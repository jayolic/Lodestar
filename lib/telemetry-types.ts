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
  hunger: number | null;
  thirst: number | null;
  bodyTemperature: number | null;
  heartRate: number | null;
  gravity: number | null;
  pressure: number | null;
  intoxication: number | null;
  externalTemperature: number | null;
  radiation: number | null;
  breathable: boolean | null;
  armistice: boolean | null;
  wallet: number | null;
  locomotion: string | null;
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
  missileWarning: string | null;
  damageNotes: DamageNote[];
  quantum: string | null;
  quantumDestination: string | null;
  quantumEtaSeconds: number | null;
  quantumDistanceM: number | null;
  landed: boolean | null;
  hydrogenFuel: number | null;
  quantumFuel: number | null;
  altitude: number | null;
  radarAltitude: number | null;
  heading: number | null;
  verticalSpeed: number | null;
  boostReserves: number | null;
  boostEngaged: boolean | null;
  boostCritical: boolean | null;
  gear: string | null;
  masterMode: string | null;
  lights: boolean | null;
  flares: number | null;
  noise: number | null;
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
    hunger: null,
    thirst: null,
    bodyTemperature: null,
    heartRate: null,
    gravity: null,
    pressure: null,
    intoxication: null,
    externalTemperature: null,
    radiation: null,
    breathable: null,
    armistice: null,
    wallet: null,
    locomotion: null,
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
    missileWarning: null,
    damageNotes: [],
    quantum: null,
    quantumDestination: null,
    quantumEtaSeconds: null,
    quantumDistanceM: null,
    landed: null,
    hydrogenFuel: null,
    quantumFuel: null,
    altitude: null,
    radarAltitude: null,
    heading: null,
    verticalSpeed: null,
    boostReserves: null,
    boostEngaged: null,
    boostCritical: null,
    gear: null,
    masterMode: null,
    lights: null,
    flares: null,
    noise: null,
    power: null,
    passphraseRequired: true,
    cargoAvailable: false,
    damageEventsAvailable: false,
    powerDistributionAvailable: false,
    ...overrides,
  };
}
