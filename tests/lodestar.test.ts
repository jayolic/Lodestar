import assert from "node:assert/strict";
import test from "node:test";
import { displayTitle, titlesMatch } from "../lib/names";
import { parseGameLog } from "../lib/gamelog";
import { missionOdds } from "../lib/odds";
import { defaultOverlayState } from "../lib/overlay-state";
import { getGameVersion, matchMissions, searchMissions } from "../lib/patch";
import { SAMPLE_GAME_LOG } from "../lib/sample-log";
import type { BlueprintPool } from "../lib/types";

test("parses contract and blueprint notifications once", () => {
  const events = parseGameLog(SAMPLE_GAME_LOG);
  assert.deepEqual(
    events.map((event) => event.type),
    ["contract_accepted", "contract_accepted", "contract_complete", "blueprint"],
  );
  assert.equal(events[0]?.type === "contract_accepted" && events[0].title, "Carefully Clear Site");
  assert.equal(events[3]?.type === "blueprint" && events[3].name, "Arclight Pistol");
});

test("ignores notification echoes", () => {
  const line =
    '<2026-03-26T17:15:41.684Z> [Notice] <UpdateNotificationItem> Added notification "Received Blueprint: Defiance Helmet Tactical: " [23] to queue.';
  assert.equal(parseGameLog(line).length, 0);
});

test("splits a pool evenly, then only across blueprints still missing", () => {
  const pool: BlueprintPool = {
    poolUuid: "pool",
    dropChance: 1,
    dropChancePercent: 100,
    items: [
      { uuid: "1", name: "Arclight Pistol", blueprintUuid: null },
      { uuid: "2", name: "P4-AR Rifle", blueprintUuid: null },
      { uuid: "3", name: "Coda Pistol", blueprintUuid: null },
      { uuid: "4", name: "Custodian SMG", blueprintUuid: null },
    ],
  };

  const fresh = missionOdds([pool], []);
  assert.equal(fresh.pools[0]?.items[0]?.chance, 0.25);

  const later = missionOdds([pool], ["arclight pistol", "p4 ar rifle"]);
  assert.equal(later.missingCount, 2);
  assert.equal(later.pools[0]?.items[2]?.chance, 0.5);
  assert.equal(later.pools[0]?.items[0]?.chance, 0);
});

test("a 25 percent pool scales the personal odds", () => {
  const pool: BlueprintPool = {
    poolUuid: "rayari",
    dropChance: 0.25,
    dropChancePercent: 25,
    items: [
      { uuid: "1", name: "One", blueprintUuid: null },
      { uuid: "2", name: "Two", blueprintUuid: null },
    ],
  };
  const odds = missionOdds([pool], []);
  assert.equal(odds.anyNewChance, 0.25);
  assert.equal(odds.pools[0]?.items[0]?.chance, 0.125);
});

test("5.0 data labels the live patch and keeps Rayari pools at 25 percent", () => {
  assert.equal(getGameVersion().code, "5.0.0-LIVE");
  const found = searchMissions({ query: "Additional Resources For Research", page: 1 });
  const rayari = found.missions.find((mission) => mission.debugName === "Rayari_Rank3_IrradiatedPearls");
  assert.ok(rayari);
  const matched = matchMissions("Additional Resources For Research");
  const detail = matched.missions.find((mission) => mission.debugName === "Rayari_Rank3_IrradiatedPearls");
  assert.equal(detail?.pools[0]?.dropChance, 0.25);
});

test("placeholder contract titles match the resolved Game.log title", () => {
  assert.equal(titlesMatch("Alert: ~mission(Location) under attack", "Alert: Checkmate under attack"), true);
  assert.equal(titlesMatch("Carefully Clear Site", "Carefully Clear Site"), true);
  assert.equal(titlesMatch("[Location] has been greenlit", "Checkmate has been greenlit"), true);
  assert.equal(displayTitle("Alert: ~mission(Location) under attack"), "Alert: … under attack");
});

test("a Stanton search still finds contracts whose system is not in the name", () => {
  const found = searchMissions({ query: "Carefully Clear Site", system: "Stanton", page: 1 });
  assert.equal(found.missions[0]?.title, "Carefully Clear Site");
});

test("overlay starts with contract and ship widgets, and one widget per tool", () => {
  const state = defaultOverlayState();
  assert.equal(state.widgets.find((widget) => widget.id === "contracts")?.visible, true);
  assert.equal(state.widgets.find((widget) => widget.id === "ship")?.visible, true);
  assert.equal(state.widgets.some((widget) => widget.id === "tool:erkul"), true);
  assert.equal(state.widgets.find((widget) => widget.id === "tool:uex")?.visible, false);
});
