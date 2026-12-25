import assert from "node:assert/strict";
import test from "node:test";
import { displayTitle, titlesMatch } from "../lib/names";
import { parseGameLog } from "../lib/gamelog";
import { latestPlayerFix, resolvePlayerBody } from "../lib/locate";
import { getSystemMap, locationsOn } from "../lib/patch";
import { missionOdds } from "../lib/odds";
import { defaultOverlayState } from "../lib/overlay-state";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DEFAULT_SPOTIFY_CLIENT_ID, codeChallenge, createCodeVerifier, playbackCommand, readSpotifyClientId, saveSpotifyClientId } from "../lib/spotify";
import { missingTranslations, translate } from "../lib/messages";
import { clampTextScale, normalizeSettings, TEXT_SCALE_MAX, TEXT_SCALE_MIN } from "../lib/settings";
import { emptyTelemetry } from "../lib/telemetry-types";
import { hangarAlertDue, hangarLightColors, hangarStatusAt, parseTrackerAnchor } from "../lib/hangars";
import { compareVersions, interpretReleaseResponse, shouldOfferUpdate } from "../lib/update";
import { getCargoShip, listCargoShips } from "../lib/ships";
import { focusPlanetUuid, moonOverlapsPlanet, moonsOf, placeMoonsAroundPlanet } from "../lib/starmap-layout";
import { resolveTradeBody, resolveTradeEndpoint } from "../lib/trade-map";
import { holdProfit, rankRoutes } from "../lib/trade-route";
import { getBlueprint, getGameVersion, getMission, matchMissions, searchBlueprints, searchMissions } from "../lib/patch";
import { reputationRequirement } from "../lib/reputation";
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

test("a contract lookup names the reputation rank and the group it is with", () => {
  const found = searchMissions({ query: "Legendary Info?", system: "Stanton", page: 1 }).missions;
  const mission = found.find((item) => item.title === "Legendary Info?");
  assert.ok(mission);
  assert.deepEqual(reputationRequirement(mission.standing, mission.faction), { rank: "Rank 3", faction: "Bit Zeros" });
  const detail = getMission(mission.uuid);
  assert.equal(detail.standing, "Rank 3");
  assert.equal(detail.faction, "Bit Zeros");
  const open = searchMissions({ query: "Jorrit Dossier: Updated Energy Anomaly Data", system: "Stanton", page: 1 }).missions[0];
  assert.equal(open?.title, "Jorrit Dossier: Updated Energy Anomaly Data");
  assert.equal(reputationRequirement(open?.standing, open?.faction), null);
});

test("a blueprint lists each awarding contract by name and system", () => {
  const found = searchBlueprints({ query: "11-Series Broadsword Cannon", page: 1 });
  const summary = found.blueprints.find((blueprint) => blueprint.name === "11-Series Broadsword Cannon");
  assert.ok(summary);
  const blueprint = getBlueprint(summary.uuid);
  const contract = blueprint.missions.find((mission) => mission.title.includes("needs stomping"));
  assert.ok(contract);
  assert.deepEqual(contract.systems, ["Pyro"]);
  assert.equal(contract.debugName, "HH_Pyro_RegionA_VLRT_Criminals_KillShip");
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

test("Hurston keeps its 5.0 position and lists Lorville from the game-file catalog", () => {
  const map = getSystemMap("stanton");
  const hurston = map.bodies.find((body) => body.name === "Hurston");
  assert.ok(hurston);
  assert.equal(typeof hurston?.x, "number");
  const places = locationsOn("stanton", "Hurston");
  assert.equal(places.some((place) => place.name === "Lorville" && place.type === "LandingZone"), true);
  assert.equal(places.some((place) => place.name === "Everus Harbor"), true);
  assert.equal(map.places.some((place) => place.name === "Lorville"), true);
});

test("Cutlass Black cargo comes from the 5.0 ship extract", () => {
  assert.equal(getCargoShip("Drake Cutlass Black")?.cargoScu, 46);
});

test("the trade ship list includes cargo ships whose hold is on the 5.0 cargo grid", () => {
  assert.equal(getCargoShip("C.O. Nomad")?.cargoScu, 24);
  assert.equal(getCargoShip("RSI Constellation Mk IV Andromeda")?.cargoScu, 96);
  assert.equal(getCargoShip("RSI Aurora Mk I CL")?.cargoScu, 6);
  assert.equal(
    listCargoShips().every((ship) => ship.cargoScu > 0),
    true,
  );
});

test("the trade ship list includes cargo ships the UEX vehicle list knows", () => {
  const ships = listCargoShips();
  assert.equal(ships.length > 121, true);
  assert.equal(getCargoShip("MISC Hull D")?.cargoScu, 6912);
  assert.equal(getCargoShip("MISC Hull E")?.cargoScu, 12288);
  assert.equal(getCargoShip("Banu Merchantman")?.cargoScu, 2880);
  assert.equal(getCargoShip("Aegis Retaliator")?.cargoScu, 74);
  assert.equal(getCargoShip("Drake Cutlass Black")?.cargoScu, 46);
  assert.equal(getCargoShip("Gatac Hyūn")?.name, "Gatac Hyun");
  assert.equal(
    ships.some((ship) => /module|pod/i.test(ship.name)),
    false,
  );
});

test("a ship's hold profit uses the smaller of cargo, buy stock, and sell demand", () => {
  const hold = holdProfit({
    buyPrice: 27550,
    sellPrice: 31000,
    buyStock: 129,
    sellDemand: 28,
    cargoScu: 46,
  });
  assert.equal(hold.loadedScu, 28);
  assert.equal(hold.profit, 28 * (31000 - 27550));
  assert.equal(hold.limitedBy, "sell demand");
});

test("the higher-profit route wins even when its buy price is not the cheapest", () => {
  const ranked = rankRoutes(
    [
      { terminalId: 1, terminal: "Small pad", place: "Norgaard", system: "Stanton", price: 24360, stock: 1 },
      { terminalId: 2, terminal: "Shubin SCD-1", place: "Daymar", system: "Stanton", price: 27550, stock: 129 },
    ],
    [{ terminalId: 3, terminal: "Area 18 TDD", place: "Area 18", system: "Stanton", price: 31000, stock: 945 }],
    46,
  );
  assert.equal(ranked[0]?.buy.terminal, "Shubin SCD-1");
  assert.equal(ranked[0]?.hold.profit, 46 * (31000 - 27550));
  assert.ok((ranked[0]?.hold.profit ?? 0) > (ranked[1]?.hold.profit ?? 0));
});

test("moons stay hidden until their planet is selected, then sit clear of the planet", () => {
  const map = getSystemMap("stanton");
  const hurston = map.bodies.find((body) => body.name === "Hurston");
  assert.ok(hurston);
  assert.equal(focusPlanetUuid(map.bodies, null, null), null);
  assert.equal(focusPlanetUuid(map.bodies, hurston?.uuid ?? null, null), hurston?.uuid);
  const daymar = map.bodies.find((body) => body.name === "Daymar");
  const crusader = map.bodies.find((body) => body.name === "Crusader");
  assert.equal(focusPlanetUuid(map.bodies, hurston?.uuid ?? null, null, [daymar?.uuid ?? null]), crusader?.uuid);
  const moons = moonsOf(map.bodies, hurston!.uuid);
  assert.deepEqual(
    moons.map((moon) => moon.name),
    ["Aberdeen", "Arial", "Ita", "Magda"],
  );
  const placed = placeMoonsAroundPlanet(
    { id: hurston!.uuid, x: 200, y: 180, radius: 22 },
    moons.map((moon) => ({ id: moon.uuid, x: 200, y: 180, radius: 11 })),
  );
  assert.equal(placed.moons.length, 4);
  for (const moon of placed.moons) {
    assert.equal(moonOverlapsPlanet({ id: hurston!.uuid, x: 200, y: 180, radius: 22 }, moon), false);
  }
});

test("trade places resolve onto the planet or moon that holds them", () => {
  const map = getSystemMap("stanton");
  assert.equal(resolveTradeBody("Area 18", map.bodies, map.places)?.name, "ArcCorp");
  assert.equal(resolveTradeBody("Lorville", map.bodies, map.places)?.name, "Hurston");
  assert.equal(resolveTradeBody("Daymar", map.bodies, map.places)?.name, "Daymar");
});

test("contract search hides unreleased missions unless asked", () => {
  const hidden = searchMissions({ system: "Stanton", page: 1 });
  const shown = searchMissions({ system: "Stanton", includeUnreleased: true, page: 1 });
  assert.equal(hidden.total, 307);
  assert.equal(shown.total, 347);
  assert.equal(hidden.missions.every((mission) => mission.released && !mission.notForRelease), true);
});

test("trade routes fall back to the moon or planet when the station is missing from the map", () => {
  const stanton = getSystemMap("stanton");
  const pyro = getSystemMap("pyro");
  const nyx = getSystemMap("nyx");
  assert.equal(
    resolveTradeEndpoint("CRU-L5 Beautiful Glen Station", "Stanton", stanton.bodies, stanton.places, [
      null,
      "Crusader Lagrange Point 5",
      "Crusader",
    ]).bodyName,
    "Crusader",
  );
  assert.equal(
    resolveTradeEndpoint("Green Imperial Housing Exchange", "Stanton", stanton.bodies, stanton.places, [
      "Yela",
      "Crusader",
      "Crusader",
    ]).bodyName,
    "Yela",
  );
  assert.equal(
    resolveTradeEndpoint("Rod's Fuel 'N Supplies", "Pyro", pyro.bodies, pyro.places, [null, "Pyro V Lagrange Point 4", "Pyro V"])
      .bodyName,
    "Pyro V",
  );
  assert.equal(resolveTradeBody("Pyro Gateway (Nyx)", nyx.bodies, nyx.places)?.name, "Pyro Gateway");
});

test("settings keep text size inside the fit range and default to English", () => {
  assert.equal(clampTextScale(2), TEXT_SCALE_MAX);
  assert.equal(clampTextScale(0.2), TEXT_SCALE_MIN);
  assert.equal(normalizeSettings({ language: "de", textSize: "large", color: "amber" }).language, "de");
  assert.equal(normalizeSettings({ language: "klingon" as never }).language, "en");
  assert.equal(translate("en", "settings"), "Settings");
  assert.equal(translate("de", "hideMap"), "Karte ausblenden");
  assert.deepEqual(missingTranslations(), []);
});

test("hangar timer reads the published community anchor and ship odds differ", () => {
  const anchor = parseTrackerAnchor("const INITIAL_OPEN_TIME = new Date('2026-12-23T19:49:17.924-04:00');");
  assert.equal(anchor, "2026-12-23T19:49:17.924-04:00");
  const open = hangarStatusAt(Date.parse("2026-12-23T23:49:17.924Z"), anchor!, "test");
  assert.equal(open.access, "open");
  assert.deepEqual(open.lightColors, hangarLightColors(open.green ?? 0, open.red ?? 0));
  assert.equal(open.lightColors?.filter((color) => color === "green").length, open.green);
  const closed = hangarStatusAt(Date.parse("2026-12-24T01:10:17.924Z"), anchor!, "test");
  assert.equal(closed.access, "closed");
  assert.deepEqual(closed.lightColors, hangarLightColors(closed.green ?? 0, closed.red ?? 0));
  assert.deepEqual(hangarLightColors(4, 0), ["green", "green", "green", "green", "off"]);
  assert.deepEqual(hangarLightColors(1, 4), ["green", "red", "red", "red", "red"]);
  assert.deepEqual(hangarLightColors(0, 0), ["off", "off", "off", "off", "off"]);
  assert.equal(hangarAlertDue(Date.parse("2026-12-24T01:10:17.924Z"), closed.opensAt, closed.access), false);
  const soon = Date.parse(closed.opensAt!) - 4 * 60 * 1000;
  assert.equal(hangarAlertDue(soon, closed.opensAt, "closed"), true);
  assert.equal(hangarAlertDue(soon, closed.opensAt, "open"), false);
});

test("update check needs no token and offers a newer public release", () => {
  assert.equal(compareVersions("0.1.9", "0.1.8"), 1);
  const hidden = interpretReleaseResponse("0.1.9", 404, null);
  assert.equal(hidden.updateAvailable, false);
  assert.equal(hidden.canInstall, false);
  assert.equal(shouldOfferUpdate(hidden), false);
  assert.match(hidden.message, /does not store a GitHub token/);
  const current = interpretReleaseResponse("0.1.9", 200, {
    tag_name: "v0.1.9",
    html_url: "https://github.com/jayolic/Lodestar/releases/tag/v0.1.9",
    assets: [{ name: "Lodestar-0.1.9-windows.zip", browser_download_url: "https://example.test/Lodestar-0.1.9-windows.zip" }],
  });
  assert.equal(current.updateAvailable, false);
  assert.equal(shouldOfferUpdate(current), false);
  const newer = interpretReleaseResponse("0.1.9", 200, {
    tag_name: "v0.2.0",
    html_url: "https://github.com/jayolic/Lodestar/releases/tag/v0.2.0",
    assets: [{ name: "Lodestar-0.2.0-windows.zip", browser_download_url: "https://example.test/Lodestar-0.2.0-windows.zip" }],
  });
  assert.equal(newer.updateAvailable, true);
  assert.equal(newer.canInstall, true);
  assert.equal(shouldOfferUpdate(newer), true);
});

test("telemetry snapshot states the official API limits", () => {
  const snapshot = emptyTelemetry();
  assert.equal(snapshot.passphraseRequired, true);
  assert.equal(snapshot.cargoAvailable, false);
  assert.equal(snapshot.damageEventsAvailable, false);
  assert.equal(snapshot.powerDistributionAvailable, false);
});

test("overlay starts with contract, ship, and Spotify widgets, and one widget per tool", () => {
  const state = defaultOverlayState();
  assert.equal(state.widgets.find((widget) => widget.id === "contracts")?.visible, true);
  assert.equal(state.widgets.find((widget) => widget.id === "ship")?.visible, true);
  assert.equal(state.widgets.find((widget) => widget.id === "spotify")?.visible, true);
  assert.equal(state.widgets.some((widget) => widget.id === "tool:erkul"), true);
  assert.equal(state.widgets.find((widget) => widget.id === "tool:uex")?.visible, false);
});

test("Spotify login uses PKCE and the official playback commands", () => {
  const verifier = createCodeVerifier();
  assert.equal(verifier.length >= 43, true);
  assert.equal(codeChallenge(verifier).includes("="), false);
  assert.deepEqual(playbackCommand("play"), { method: "PUT", path: "play" });
  assert.deepEqual(playbackCommand("pause"), { method: "PUT", path: "pause" });
  assert.deepEqual(playbackCommand("next"), { method: "POST", path: "next" });
  assert.deepEqual(playbackCommand("previous"), { method: "POST", path: "previous" });
});

test("a Spotify Client ID saved in the local data folder is reused", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "lodestar-spotify-"));
  const previous = process.env.LODESTAR_DATA_DIR;
  process.env.LODESTAR_DATA_DIR = dir;
  try {
    assert.equal(await readSpotifyClientId(), DEFAULT_SPOTIFY_CLIENT_ID);
    const clientId = "lodestarTestClient01";
    await saveSpotifyClientId(clientId);
    assert.equal(await readSpotifyClientId(), clientId);
    const saved = JSON.parse(await readFile(path.join(dir, "spotify-client.json"), "utf8")) as { clientId?: string };
    assert.equal(saved.clientId, clientId);
  } finally {
    if (previous === undefined) delete process.env.LODESTAR_DATA_DIR;
    else process.env.LODESTAR_DATA_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
