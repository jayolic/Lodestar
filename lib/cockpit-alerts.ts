import type { TelemetrySnapshot } from "@/lib/telemetry-types";

export type CockpitAlert = {
  id: string;
  text: string;
};

export function cockpitAlerts(snapshot: TelemetrySnapshot): CockpitAlert[] {
  if (!snapshot.connected) return [];
  const alerts: CockpitAlert[] = [];
  if (snapshot.missileWarning && snapshot.missileWarning !== "nominal" && snapshot.missileWarning !== "off") {
    alerts.push({ id: "missile", text: `Missile warning: ${snapshot.missileWarning}` });
  }
  if (snapshot.shield != null && snapshot.shield <= 0.05) alerts.push({ id: "shields", text: "Shields are down." });
  if (snapshot.hull != null && snapshot.hull <= 0.25) alerts.push({ id: "hull", text: "Hull is critical." });
  if (snapshot.oxygen != null && snapshot.oxygen <= 0.25) alerts.push({ id: "oxygen", text: "Oxygen is low." });
  if (snapshot.health != null && snapshot.health <= 0.3) alerts.push({ id: "health", text: "Health is low." });
  if (
    snapshot.radarAltitude != null &&
    snapshot.speed != null &&
    snapshot.radarAltitude < 80 &&
    snapshot.speed > 40 &&
    snapshot.landed !== true
  ) {
    alerts.push({ id: "terrain", text: "Pull up. Radar altitude is low for this speed." });
  }
  if (snapshot.boostCritical) alerts.push({ id: "boost", text: "Boost reserves are critical." });
  return alerts;
}

export function demoTelemetry(): TelemetrySnapshot {
  return {
    connected: true,
    localOnly: true,
    error: null,
    updatedAt: new Date().toISOString(),
    gameState: "playing",
    player: "Demo pilot",
    location: "Stanton · Crusader · Port Olisar",
    jurisdiction: "UEE",
    crimeStat: 0,
    health: 0.92,
    oxygen: 0.88,
    hunger: 0.7,
    thirst: 0.64,
    bodyTemperature: 36.6,
    heartRate: 78,
    gravity: 0.2,
    pressure: 1,
    intoxication: 0,
    externalTemperature: 18,
    radiation: 0,
    breathable: true,
    armistice: false,
    wallet: 125000,
    locomotion: "seated",
    trackedContract: "Demo haul to Area18",
    trackedObjective: "Deliver the cargo",
    vehicle: "Drake Cutlass Black",
    vehicleClass: "Cutlass Black",
    vehicleManufacturer: "Drake Interplanetary",
    vehicleType: "spaceship",
    speed: 210,
    shield: 0.8,
    shieldFaces: [0.8, 0.76, 0.82, 0.79],
    hull: 0.94,
    hitWarning: "nominal",
    missileWarning: "nominal",
    damageNotes: [],
    quantum: "idle",
    quantumDestination: null,
    quantumEtaSeconds: null,
    quantumDistanceM: null,
    landed: false,
    hydrogenFuel: 0.72,
    quantumFuel: 0.61,
    altitude: 4200,
    radarAltitude: 860,
    heading: 128,
    verticalSpeed: -4,
    boostReserves: 0.7,
    boostEngaged: false,
    boostCritical: false,
    gear: "retracted",
    masterMode: "scm",
    lights: true,
    flares: 12,
    noise: 8,
    power: [
      { id: "powerplants", on: true },
      { id: "engines", on: true },
      { id: "weapons", on: true },
      { id: "coolers", on: true },
      { id: "lifeSupport", on: true },
      { id: "gravityGenerators", on: true },
      { id: "sensors", on: true },
      { id: "shieldGenerators", on: true },
      { id: "shieldEmitters", on: true },
    ],
    passphraseRequired: true,
    cargoAvailable: false,
    damageEventsAvailable: false,
    powerDistributionAvailable: false,
  };
}
