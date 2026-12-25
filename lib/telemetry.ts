import path from "node:path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import type { TelemetrySnapshot } from "@/lib/telemetry-types";

export type { TelemetrySnapshot };

type StreamCall = grpc.ClientReadableStream<Record<string, unknown>>;

const EMPTY: TelemetrySnapshot = {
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
  speed: null,
  shield: null,
  hull: null,
  quantum: null,
  quantumDestination: null,
  landed: null,
};

const globalStore = globalThis as typeof globalThis & {
  lodestarTelemetry?: {
    snapshot: TelemetrySnapshot;
    call: StreamCall | null;
    client: grpc.Client | null;
    tracked: { title: string | null; objective: string | null };
  };
};

function store() {
  if (!globalStore.lodestarTelemetry) {
    globalStore.lodestarTelemetry = {
      snapshot: { ...EMPTY },
      call: null,
      client: null,
      tracked: { title: null, objective: null },
    };
  }
  return globalStore.lodestarTelemetry;
}

export function telemetrySnapshot(): TelemetrySnapshot {
  return store().snapshot;
}

export function remoteTelemetrySnapshot(): TelemetrySnapshot {
  return {
    ...EMPTY,
    localOnly: false,
    error: "Ship telemetry only works when Lodestar is running on the same computer as Star Citizen.",
  };
}

export function isLocalHost(host: string | null): boolean {
  if (!host) return false;
  const value = host.trim().toLowerCase();
  if (value === "localhost" || value.startsWith("localhost:")) return true;
  if (value === "127.0.0.1" || value.startsWith("127.0.0.1:")) return true;
  if (value === "[::1]" || value.startsWith("[::1]:") || value === "::1") return true;
  return false;
}

export function disconnectTelemetry() {
  const current = store();
  current.call?.cancel();
  current.client?.close();
  current.call = null;
  current.client = null;
  current.tracked = { title: null, objective: null };
  current.snapshot = { ...EMPTY };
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
  current.snapshot = { ...EMPTY, connected: false, error: "Waiting for the game" };

  call.on("data", (frame: Record<string, unknown>) => {
    current.snapshot = shapeFrame(frame, current.tracked);
  });
  call.on("error", (error: grpc.ServiceError) => {
    current.snapshot = {
      ...current.snapshot,
      connected: false,
      error: friendlyError(error),
    };
    current.call = null;
    current.client?.close();
    current.client = null;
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
): TelemetrySnapshot {
  const game = asRecord(frame.game);
  const actor = asRecord(frame.actor);
  const state = asRecord(actor.state);
  const vitals = asRecord(actor.vitals);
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

  return {
    connected: true,
    localOnly: true,
    error: null,
    updatedAt: new Date().toISOString(),
    gameState: label(game.state),
    player: text(state.playerName),
    location: hierarchy
      .map((entry) => text(asRecord(entry).displayName))
      .filter((name): name is string => Boolean(name))
      .join(" · ") || null,
    jurisdiction: text(jurisdiction.displayName),
    crimeStat: number(state.crimeStat),
    health: ratio(health),
    oxygen: ratio(oxygen),
    trackedContract: tracked.title,
    trackedObjective: tracked.objective,
    vehicle: text(vehicle.name),
    speed: number(instruments.speed),
    shield: number(shields.level),
    hull: number(vehicle.health),
    quantum: label(quantum.state),
    quantumDestination: text(destination.displayName),
    landed: typeof flightState.isLanded === "boolean" ? flightState.isLanded : null,
  };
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
  return typeof value === "number" && Number.isFinite(value) ? value : null;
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
    .replace(/^[A-Z0-9]+_STATE_/, "")
    .replace(/_/g, " ")
    .toLowerCase();
}
