import assert from "node:assert/strict";
import test from "node:test";
import { displayTitle, titlesMatch } from "../lib/names";
import { parseGameLog } from "../lib/gamelog";
import { latestPlayerFix, resolvePlayerBody } from "../lib/locate";
import { getSystemMap } from "../lib/patch";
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

test("reads the latest place from Game.log and puts it on the starmap", () => {
  const text = `
<2026-12-24T18:01:00.000Z> [Notice] Player entered zone OOC_Stanton_4_microTech [Team_CoreGameplayFeatures][Zones]
<2026-12-24T18:04:11.120Z> [Notice] <RequestLocationInventory> Player[Pilot] requested inventory for Location[Stanton4_NewBabbage]
<2026-12-24T18:10:00.000Z> [Notice] Player entered zone OOC_Stanton_2b_Daymar [Team_CoreGameplayFeatures][Zones]
`.trim();
  const fix = latestPlayerFix(text);
  assert.equal(fix?.label, "Daymar");
  assert.equal(fix?.system, "stanton");
  const body = resolvePlayerBody(getSystemMap("stanton").bodies, fix);
  assert.equal(body?.name, "Daymar");

  const city = latestPlayerFix(
    '<2026-12-24T18:04:11.120Z> [Notice] Player[Pilot] requested inventory for Location[Stanton4_NewBabbage]',
  );
  assert.equal(city?.label, "New Babbage");
  assert.equal(resolvePlayerBody(getSystemMap("stanton").bodies, city)?.name, "microTech");
});

test("duplicate snapshot rows do not appear twice in contract search", () => {
  const found = searchMissions({ query: "REFUEL REQUEST", system: "Stanton", page: 1 });
  const keys = found.missions.map((mission) => `${mission.uuid}:${mission.debugName ?? ""}`);
  assert.equal(keys.length, new Set(keys).size);
});

test("contract search hides unreleased missions unless asked", () => {
  const hidden = searchMissions({ system: "Stanton", page: 1 });
  const shown = searchMissions({ system: "Stanton", includeUnreleased: true, page: 1 });
  assert.equal(hidden.total, 306);
  assert.equal(shown.total, 346);
  assert.equal(hidden.missions.every((mission) => mission.released && !mission.notForRelease), true);
});

test("overlay starts with contract and ship widgets, and one widget per tool", () => {
  const state = defaultOverlayState();
  assert.equal(state.widgets.find((widget) => widget.id === "contracts")?.visible, true);
  assert.equal(state.widgets.find((widget) => widget.id === "ship")?.visible, true);
  assert.equal(state.widgets.some((widget) => widget.id === "tool:erkul"), true);
  assert.equal(state.widgets.find((widget) => widget.id === "tool:uex")?.visible, false);
});
