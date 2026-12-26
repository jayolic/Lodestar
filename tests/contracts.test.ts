import assert from "node:assert/strict";
import test from "node:test";
import { applyLogEvents, dropSessionContracts } from "../lib/contracts";
import { parseGameLog } from "../lib/gamelog";
import { missionOdds } from "../lib/odds";
import { matchMissions } from "../lib/patch";
import { SAMPLE_GAME_LOG } from "../lib/sample-log";
import { isLocalHost, remoteTelemetrySnapshot } from "../lib/telemetry";
import type { BlueprintPool } from "../lib/types";
import { createRequire } from "node:module";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const desktopWatch = require("../electron/log-watch.cjs") as {
  EMPTY_WATCH: { offset: number; header: string; remainder: string };
  readLogAdvance: (
    filePath: string,
    cursor: { offset: number; header: string; remainder: string },
  ) => { reset: boolean; text: string; cursor: { offset: number; header: string; remainder: string } };
};

test("parses Game.log mission ids for contract events", () => {
  const events = parseGameLog(SAMPLE_GAME_LOG);
  assert.equal(events[0]?.type === "contract_accepted" && events[0].missionId, "11111111-1111-1111-1111-111111111111");
  assert.equal(events[2]?.type === "contract_complete" && events[2].missionId, "11111111-1111-1111-1111-111111111111");
});

test("keeps two accepted contracts that share a title when mission ids differ", () => {
  const events = parseGameLog(`
<2026-12-24T18:04:11.120Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  URGENT CONVOY REFUEL: " [12] to queue. MissionId: [aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa]
<2026-12-24T18:05:11.120Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  URGENT CONVOY REFUEL: " [13] to queue. MissionId: [bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb]
<2026-12-24T18:22:48.901Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Complete:  URGENT CONVOY REFUEL: " [18] to queue. MissionId: [aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa]
`);
  const contracts = applyLogEvents([], events, "log");
  assert.equal(contracts.length, 1);
  assert.equal(contracts[0]?.logMissionId, "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
  assert.equal(contracts[0]?.status, "active");
});

test("a completed or failed contract drops off, and a new Game.log session drops leftover log contracts", () => {
  const failed = applyLogEvents(
    [],
    parseGameLog(`
<2026-12-24T18:04:11.120Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  Carefully Clear Site: " [12] to queue. MissionId: [11111111-1111-1111-1111-111111111111]
<2026-12-24T18:22:48.901Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Failed:  Carefully Clear Site: " [18] to queue. MissionId: [11111111-1111-1111-1111-111111111111]
`),
    "log",
  );
  assert.equal(failed.length, 0);

  const leftover = applyLogEvents([], parseGameLog(SAMPLE_GAME_LOG), "log");
  const manuals = dropSessionContracts([
    ...leftover,
    {
      id: "pin",
      title: "Pinned run",
      acceptedAt: "2026-12-24T18:00:00.000Z",
      source: "manual",
      status: "active",
      missionUuids: ["manual-uuid"],
      logMissionId: null,
    },
    {
      id: "stale",
      title: "Old complete",
      acceptedAt: "2026-12-24T18:00:00.000Z",
      source: "log",
      status: "complete",
      missionUuids: [],
      logMissionId: "old",
    },
  ]);
  assert.equal(leftover.length, 1);
  assert.equal(leftover[0]?.title, "Additional Resources For Research");
  assert.deepEqual(
    manuals.map((item) => item.title),
    ["Pinned run"],
  );
});

test("match returns every contract that shares a duplicated title", () => {
  const matched = matchMissions("URGENT CONVOY REFUEL");
  assert.equal(matched.exact, true);
  assert.equal(matched.missions.length, 36);
  const purchase = matchMissions("Lrg. Purchase Order: Ship Mined Ore");
  assert.equal(purchase.missions.length, 31);
});

test("duplicate pool entries do not dilute personal odds", () => {
  const pool: BlueprintPool = {
    poolUuid: "dup",
    dropChance: 1,
    dropChancePercent: 100,
    items: [
      { uuid: "1", name: "BroadSpec", blueprintUuid: null },
      { uuid: "2", name: "BroadSpec", blueprintUuid: null },
      { uuid: "3", name: "Surveyor", blueprintUuid: null },
    ],
  };
  const odds = missionOdds([pool], []);
  assert.equal(odds.missingCount, 2);
  assert.equal(odds.pools[0]?.items.length, 2);
  assert.equal(odds.pools[0]?.items[0]?.chance, 0.5);
});

test("remote telemetry stub omits live ship fields", () => {
  const stub = remoteTelemetrySnapshot();
  assert.equal(stub.player, null);
  assert.equal(stub.location, null);
  assert.equal(stub.connected, false);
  assert.equal(isLocalHost("[::1]:43147"), true);
  assert.equal(isLocalHost("127.0.0.1:43147"), true);
  assert.equal(isLocalHost("overlay.example"), false);
});

test("desktop Game.log watch resets on rotation and holds a partial line", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lodestar-log-"));
  const file = path.join(dir, "Game.log");
  const headerA = '<2026-12-24T18:00:00.000Z> Log started';
  const headerB = '<2026-12-24T19:00:00.000Z> Log started';
  writeFileSync(
    file,
    `${headerA}\nAdded notification "Received Blueprint: Arclight Pistol: " [19] to queue.\nAdded notification "Received Blueprint: P4-AR`,
  );
  const first = desktopWatch.readLogAdvance(file, desktopWatch.EMPTY_WATCH);
  assert.equal(first.text.includes("Arclight Pistol"), true);
  assert.equal(first.cursor.remainder.includes("P4-AR"), true);

  writeFileSync(
    file,
    `${headerB}\nAdded notification "Contract Accepted:  Carefully Clear Site: " [12] to queue.\n${"x".repeat(400)}`,
  );
  const rotated = desktopWatch.readLogAdvance(file, first.cursor);
  assert.equal(rotated.reset, true);
  assert.equal(rotated.text.includes("Carefully Clear Site"), true);
});
