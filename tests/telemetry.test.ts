import assert from "node:assert/strict";
import test from "node:test";
import { DELETE, GET } from "../app/api/telemetry/route";
import { remoteTelemetrySnapshot, telemetrySnapshot } from "../lib/telemetry";
import { emptyTelemetry, type TelemetrySnapshot } from "../lib/telemetry-types";

const LIVE: TelemetrySnapshot = emptyTelemetry({
  connected: true,
  localOnly: true,
  error: null,
  updatedAt: "2026-12-24T22:00:00.000Z",
  gameState: "playing",
  player: "TestPilot",
  location: "Stanton · Crusader",
  jurisdiction: "UEE",
  crimeStat: 0,
  health: 1,
  oxygen: 1,
  trackedContract: "Carefully Clear Site",
  trackedObjective: "Reach the site",
  vehicle: "Avenger Titan",
  speed: 120,
  shield: 1,
  hull: 1,
  quantum: null,
  quantumDestination: null,
  landed: false,
});

function seedLiveSnapshot() {
  const globalStore = globalThis as typeof globalThis & {
    lodestarTelemetry?: {
      snapshot: TelemetrySnapshot;
      call: null;
      client: null;
      tracked: { title: string | null; objective: string | null };
      damage: { hull: number | null; shield: number | null; hit: string | null; notes: [] };
    };
  };
  globalStore.lodestarTelemetry = {
    snapshot: { ...LIVE },
    call: null,
    client: null,
    tracked: { title: LIVE.trackedContract, objective: LIVE.trackedObjective },
    damage: { hull: null, shield: null, hit: null, notes: [] },
  };
}

test("remote telemetry stub omits live ship fields", () => {
  const stub = remoteTelemetrySnapshot();
  assert.equal(stub.connected, false);
  assert.equal(stub.localOnly, false);
  assert.equal(stub.player, null);
  assert.equal(stub.location, null);
  assert.equal(stub.vehicle, null);
  assert.equal(stub.trackedContract, null);
});

test("non-local GET does not return the live telemetry snapshot", async () => {
  seedLiveSnapshot();
  const response = await GET(
    new Request("http://overlay.example/api/telemetry", {
      headers: { host: "overlay.example" },
    }),
  );
  const payload = (await response.json()) as TelemetrySnapshot;
  assert.equal(response.status, 200);
  assert.equal(payload.connected, false);
  assert.equal(payload.localOnly, false);
  assert.equal(payload.player, null);
  assert.equal(payload.location, null);
  assert.equal(payload.vehicle, null);
  assert.equal(payload.trackedContract, null);
  assert.equal(telemetrySnapshot().player, "TestPilot");
});

test("local GET still returns the live telemetry snapshot", async () => {
  seedLiveSnapshot();
  const response = await GET(
    new Request("http://127.0.0.1:43147/api/telemetry", {
      headers: { host: "127.0.0.1:43147" },
    }),
  );
  const payload = (await response.json()) as TelemetrySnapshot;
  assert.equal(response.status, 200);
  assert.equal(payload.connected, true);
  assert.equal(payload.player, "TestPilot");
  assert.equal(payload.location, "Stanton · Crusader");
});

test("non-local DELETE cannot drop the telemetry stream", async () => {
  seedLiveSnapshot();
  const response = await DELETE(
    new Request("http://overlay.example/api/telemetry", {
      method: "DELETE",
      headers: { host: "overlay.example" },
    }),
  );
  assert.equal(response.status, 409);
  assert.equal(telemetrySnapshot().player, "TestPilot");
  assert.equal(telemetrySnapshot().connected, true);
});
