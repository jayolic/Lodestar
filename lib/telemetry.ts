import path from "node:path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import { emptyTelemetry, type DamageNote, type PowerSystem, type TelemetrySnapshot } from "@/lib/telemetry-types";

export type { TelemetrySnapshot };

type StreamCall = grpc.ClientReadableStream<Record<string, unknown>>;

const POWER_IDS = [
  "powerplants",
  "engines",
  "weapons",
  "coolers",
  "lifeSupport",
  "gravityGenerators",
  "sensors",
  "shieldGenerators",
  "shieldEmitters",
] as const;

const globalStore = globalThis as typeof globalThis & {
  lodestarTelemetry?: {
    snapshot: TelemetrySnapshot;
    call: StreamCall | null;
    client: grpc.Client | null;
    tracked: { title: string | null; objective: string | null };
    damage: { hull: number | null; shield: number | null; hit: string | null; notes: DamageNote[] };
  };
};

function store() {
  if (!globalStore.lodestarTelemetry) {
    globalStore.lodestarTelemetry = {
      snapshot: emptyTelemetry(),
      call: null,
      client: null,
      tracked: { title: null, objective: null },
      damage: { hull: null, shield: null, hit: null, notes: [] },
    };
  }
  return globalStore.lodestarTelemetry;
}

export function telemetrySnapshot(): TelemetrySnapshot {
  return store().snapshot;
}

export function remoteTelemetrySnapshot(): TelemetrySnapshot {
  return emptyTelemetry({
    localOnly: false,
    error: "Ship telemetry only works when Lodestar is running on the same computer as Star Citizen.",
  });
}

export function hostName(host: string | null): string {
  if (!host) return "";
  const value = host.trim().toLowerCase();
  return value.startsWith("[") ? value.slice(0, value.indexOf("]") + 1) : (value.split(":")[0] ?? "");
}

export function isLocalHost(host: string | null): boolean {
  const name = hostName(host);
  return name === "127.0.0.1" || name === "localhost" || name === "[::1]" || name === "::1";
}

export function isPrivateHost(host: string | null): boolean {
  if (isLocalHost(host)) return true;
  const name = hostName(host);
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(name)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(name)) return true;
  const match = /^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(name);
  if (!match) return false;
  const second = Number(match[1]);
  return second >= 16 && second <= 31;
}

export function disconnectTelemetry() {
  const current = store();
  current.call?.cancel();
  current.client?.close();
  current.call = null;
  current.client = null;
  current.tracked = { title: null, objective: null };
  current.damage = { hull: null, shield: null, hit: null, notes: [] };
  current.snapshot = emptyTelemetry();
}

export async function connectTelemetry(passphrase: string): Promise<TelemetrySnapshot> {
  disconnectTelemetry();
  const current = store();

  const definition = protoLoader.loadSync(
    [
      path.join(process.cwd(), "vendor/sc-telemetry/sc/game/telemetry/v1/api.proto"),
      path.join(process.cwd(), "vendor/sc-telemetry/sc/game/telemetry/v1/types.proto"),
    ],
    {
      keepCase: false,
      longs: String,
      enums: String,
      defaults: false,
      oneofs: true,
      includeDirs: [path.join(process.cwd(), "vendor/sc-telemetry")],
    },
  );
  const loaded = grpc.loadPackageDefinition(definition) as unknown as {
    sc: {
      game: {
        telemetry: {
          v1: {
            GameTelemetryService: new (address: string, credentials: grpc.ChannelCredentials) => grpc.Client & {
              TelemetryStream: (request: object, metadata: grpc.Metadata) => StreamCall;
            };
          };
        };
      };
    };
  };

  const client = new loaded.sc.game.telemetry.v1.GameTelemetryService(
    "127.0.0.1:2942",
    grpc.credentials.createInsecure(),
  );
  const metadata = new grpc.Metadata();
  metadata.set("authorization", `Bearer ${passphrase}`);
  const call = client.TelemetryStream({}, metadata);
  current.client = client;
  current.call = call;
  current.snapshot = emptyTelemetry({ connected: false, error: "Waiting for the game" });

  call.on("data", (frame: Record<string, unknown>) => {
    current.snapshot = shapeFrame(frame, current.tracked, current.damage);
  });
  call.on("error", (error: grpc.ServiceError) => {
    current.snapshot = {
      ...current.snapshot,
      connected: false,
      error: friendlyError(error),
    };
    current.call = null;
  });
  call.on("end", () => {
    if (current.snapshot.connected) {
      current.snapshot = { ...current.snapshot, connected: false, error: "Telemetry stream ended" };
    }
  });

  await firstFrame(call);
  return current.snapshot;
}

function firstFrame(call: StreamCall): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(), 2500);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    call.once("data", done);
    call.once("error", done);
  });
}

function shapeFrame(
  frame: Record<string, unknown>,
  tracked: { title: string | null; objective: string | null },
  damage: { hull: number | null; shield: number | null; hit: string | null; notes: DamageNote[] },
): TelemetrySnapshot {
  const game = asRecord(frame.game);
  const actor = asRecord(frame.actor);
  const state = asRecord(actor.state);
  const vitals = asRecord(actor.vitals);
  const environment = asRecord(actor.environment);
  const location = asRecord(state.location);
  const hierarchy = Array.isArray(location.hierarchy) ? location.hierarchy : [];
  const contract = asRecord(state.trackedContract);
  const details = asRecord(contract.details);
  if (typeof details.title === "string" && details.title) tracked.title = details.title;
  const objective = asRecord(details.currentObjective);
  if (typeof objective.text === "string" && objective.text) tracked.objective = objective.text;
  if (!state.trackedContract) {
    tracked.title = null;
    tracked.objective = null;
  }

  const vehicleRoot = asRecord(frame.vehicle);
  const vehicle = asRecord(vehicleRoot.state);
  const flight = asRecord(vehicle.flight);
  const instruments = asRecord(flight.instruments);
  const flightState = asRecord(flight.state);
  const shields = asRecord(vehicle.shields);
  const quantum = asRecord(vehicle.quantumTravel);
  const destination = asRecord(quantum.destination);
  const jurisdiction = asRecord(location.jurisdiction);
  const health = asRecord(vitals.health);
  const oxygen = asRecord(vitals.oxygen);
  const hunger = asRecord(vitals.hunger);
  const thirst = asRecord(vitals.thirst);
  const bodyTemperature = asRecord(vitals.bodyTemperature);
  const boost = asRecord(instruments.boost);
  const masterMode = asRecord(vehicle.masterMode);
  const weapons = asRecord(frame.weapons);
  const countermeasures = Array.isArray(weapons.countermeasures) ? weapons.countermeasures : [];
  const annunciators = asRecord(vehicle.annunciators);
  const powerState = asRecord(vehicle.power);
  const hull = number(vehicle.health);
  const shield = number(shields.level);
  const hitWarning = label(annunciators.hit);
  const at = new Date().toISOString();
  noteDrop(damage, "hull", hull, at);
  noteDrop(damage, "shield", shield, at);
  if (hitWarning && hitWarning !== damage.hit && hitWarning !== "nominal" && hitWarning !== "off") {
    damage.notes = [{ at, text: `Hit warning: ${hitWarning}` }, ...damage.notes].slice(0, 8);
  }
  damage.hull = hull;
  damage.shield = shield;
  damage.hit = hitWarning;
  const faces = Array.isArray(shields.faces)
    ? shields.faces.filter((face): face is number => typeof face === "number" && Number.isFinite(face))
    : [];

  return emptyTelemetry({
    connected: true,
    localOnly: true,
    error: null,
    updatedAt: at,
    gameState: label(game.state),
    player: text(state.playerName),
    location:
      hierarchy
        .map((entry) => text(asRecord(entry).displayName))
        .filter((name): name is string => Boolean(name))
        .join(" · ") || null,
    jurisdiction: text(jurisdiction.displayName),
    crimeStat: number(state.crimeStat),
    health: ratio(health),
    oxygen: ratio(oxygen),
    hunger: ratio(hunger),
    thirst: ratio(thirst),
    bodyTemperature: number(bodyTemperature.current),
    heartRate: number(vitals.heartRate),
    gravity: number(vitals.gravity),
    pressure: number(vitals.pressure),
    intoxication: number(vitals.intoxicationLevel),
    externalTemperature: number(environment.externalTemperature),
    radiation: number(environment.ambientRadiationRate),
    breathable: typeof environment.breathableAtmosphere === "boolean" ? environment.breathableAtmosphere : null,
    armistice: typeof location.armisticeZone === "boolean" ? location.armisticeZone : null,
    wallet: number(state.uecBalance),
    locomotion: label(state.locomotion),
    trackedContract: tracked.title,
    trackedObjective: tracked.objective,
    vehicle: text(vehicle.name) ?? text(vehicle.className),
    vehicleClass: text(vehicle.className),
    vehicleManufacturer: text(vehicle.manufacturer),
    vehicleType: label(vehicle.type),
    speed: number(instruments.speed),
    shield,
    shieldFaces: faces,
    hull,
    hitWarning,
    missileWarning: label(annunciators.misl),
    damageNotes: damage.notes,
    quantum: label(quantum.state),
    quantumDestination: text(destination.displayName),
    quantumEtaSeconds: number(quantum.etaSeconds),
    quantumDistanceM: number(quantum.remainingDistanceM),
    landed: typeof flightState.isLanded === "boolean" ? flightState.isLanded : null,
    hydrogenFuel: number(instruments.hydrogenFuel),
    quantumFuel: number(instruments.quantumFuel),
    altitude: number(instruments.altitude),
    radarAltitude: number(instruments.radarAltitude),
    heading: number(instruments.heading),
    verticalSpeed: number(instruments.verticalSpeedIndicator),
    boostReserves: number(boost.reserves),
    boostEngaged: typeof boost.engaged === "boolean" ? boost.engaged : null,
    boostCritical: typeof boost.critical === "boolean" ? boost.critical : null,
    gear: label(flightState.gear),
    masterMode: label(masterMode.mode),
    lights: typeof vehicle.lightsEnabled === "boolean" ? vehicle.lightsEnabled : null,
    flares: countermeasureAmount(countermeasures, "COUNTERMEASURE_TYPE_DECOY"),
    noise: countermeasureAmount(countermeasures, "COUNTERMEASURE_TYPE_NOISE"),
    power: powerSystems(powerState),
  });
}

function countermeasureAmount(entries: unknown[], type: string): number | null {
  let total = 0;
  let found = false;
  for (const entry of entries) {
    const row = asRecord(entry);
    if (row.type !== type) continue;
    const amount = number(row.amount);
    if (amount == null) continue;
    total += amount;
    found = true;
  }
  return found ? total : null;
}

function noteDrop(
  damage: { hull: number | null; shield: number | null; notes: DamageNote[] },
  kind: "hull" | "shield",
  next: number | null,
  at: string,
) {
  const previous = damage[kind];
  if (previous == null || next == null || next >= previous - 0.001) return;
  const from = Math.round(previous * 100);
  const to = Math.round(next * 100);
  damage.notes = [{ at, text: `${kind === "hull" ? "Hull" : "Shields"} fell from ${from}% to ${to}%` }, ...damage.notes].slice(0, 8);
}

function powerSystems(power: Record<string, unknown>): PowerSystem[] | null {
  if (Object.keys(power).length === 0) return null;
  const fields: Record<(typeof POWER_IDS)[number], string> = {
    powerplants: "powerplants",
    engines: "engines",
    weapons: "weapons",
    coolers: "coolers",
    lifeSupport: "lifeSupport",
    gravityGenerators: "gravityGenerators",
    sensors: "sensors",
    shieldGenerators: "shieldGenerators",
    shieldEmitters: "shieldEmitters",
  };
  return POWER_IDS.map((id) => ({ id, on: power[fields[id]] === true }));
}

function friendlyError(error: grpc.ServiceError): string {
  if (error.code === grpc.status.UNAUTHENTICATED) return "The telemetry passphrase was rejected. Copy the current one from the game options.";
  if (error.code === grpc.status.UNAVAILABLE) return "Star Citizen is not offering telemetry on this computer. Turn on Game Telemetry in Options.";
  if (error.code === grpc.status.RESOURCE_EXHAUSTED) return "Too many wrong passphrases. Wait a second and try the current one.";
  return "Could not read telemetry from the game.";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function ratio(gauge: Record<string, unknown>): number | null {
  const current = number(gauge.current);
  const max = number(gauge.max);
  if (current == null || max == null || max <= 0) return current;
  return current / max;
}

function label(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return value
    .replace(/^[A-Z0-9_]+_STATE_/, "")
    .replace(/^(VEHICLE_TYPE_|ANNUNCIATOR_STATE_)/, "")
    .replace(/_/g, " ")
    .toLowerCase();
}
