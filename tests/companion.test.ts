import assert from "node:assert/strict";
import test from "node:test";
import { getRecipe, listRecipes, qualityEffect, shoppingList } from "../lib/craft";
import { loadOrder } from "../lib/hauling";
import { reputationLadders } from "../lib/ladders";
import { getOre, listMiningPlaces, loadoutAdvice, lookupSignature, refineryMinutesLeft, rockScanHelp, signatureTable } from "../lib/mining";
import { hologramFrameSrc } from "../lib/ship-visual";
import { embedModeFor } from "../lib/linked-tools";
import { defaultCockpitLayout, parseCockpitLayout, toggleHidden } from "../lib/cockpit-layout";
import { listCargoShips } from "../lib/ships";
import { matchCatalogShip, resolveShipVisual, shipModelReport } from "../lib/ship-visual";
import { shopPlaceLabel } from "../lib/shop-label";
import { cockpitAlerts, demoTelemetry } from "../lib/cockpit-alerts";
import { normalizeGameKey } from "../lib/game-keys";
import { clearTelemetryPassphrase, readTelemetryPassphrase, saveTelemetryPassphrase, telemetryPassphraseSaved } from "../lib/telemetry-passphrase";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { missionPay } from "../lib/mission-pay";
import { getMission, searchMissions } from "../lib/patch";
import { locateOnBody, parseShowLocation, surfaceNav } from "../lib/showlocation";
import { bestBuyers, budgetHold, cargoGridFit, enRouteTrips } from "../lib/trade-plan";
import { listWikelo, wikeloMissing } from "../lib/verse";
import { defaultOverlayState } from "../lib/overlay-state";
import snapshot from "../data/bodies-5.0.json";

test("craft recipes include ingredients, time, quality, and a shopping total", () => {
  const recipes = listRecipes("Akura");
  assert.equal(recipes.length > 0, true);
  const recipe = getRecipe(recipes[0]!.uuid);
  assert.equal(Boolean(recipe?.craftTimeLabel), true);
  assert.equal((recipe?.ingredients.length ?? 0) > 0, true);
  const quality = qualityEffect([500, 700]);
  assert.equal(quality.outputQuality, 600);
  const shop = shoppingList(recipe ? [recipe] : []);
  assert.equal(shop.length > 0, true);
});

test("mining signature lookup names Quantainium and keeps scan help local", () => {
  const hits = lookupSignature(3170);
  assert.equal(hits.some((hit) => hit.ore === "Quantainium" && hit.rocks === 1), true);
  const ore = getOre("Quantainium");
  assert.equal((ore?.locations.length ?? 0) > 0, true);
  const scan = rockScanHelp({ signature: 6340, composition: "Quantainium" });
  assert.equal(scan.hits.some((hit) => hit.rocks === 2), true);
  const advice = loadoutAdvice({ ore: "Quantainium", resistance: 0.9, instability: 900 });
  assert.equal(advice.laser.length > 0, true);
  const percent = loadoutAdvice({ ore: "Quantainium", resistance: 35, instability: 120 });
  assert.equal(percent.laser, "Arbor MH1");
});

test("showlocation gives heading, distance, and arrival height", () => {
  const parsed = parseShowLocation("Coordinates: x:12905757636.431 y:40955550.56 z:295167");
  assert.equal(parsed?.x, 12905757636.431);
  const aberdeen = snapshot.bodies.find((body) => body.name === "Aberdeen");
  assert.equal(Boolean(aberdeen?.radiusM), true);
  const fix = locateOnBody({
    x: aberdeen!.x,
    y: aberdeen!.y,
    z: aberdeen!.z + (aberdeen!.radiusM ?? 0),
    raw: "test",
  });
  assert.equal(fix?.name, "Aberdeen");
  assert.equal(Math.abs(fix?.heightM ?? 99) < 5, true);
  const nav = surfaceNav(fix!, { latitude: 0, longitude: 10, heightM: 0 });
  assert.equal(nav.distanceM > 0, true);
  assert.equal(nav.heading >= 0 && nav.heading < 360, true);
});

test("trade planning respects budget, held cargo, en-route stops, and cargo grid", () => {
  const route = {
    buy: { terminalId: 1, terminal: "Buy", place: "Area18", system: "Stanton", price: 100, stock: 50 },
    sell: { terminalId: 2, terminal: "Sell", place: "Lorville", system: "Stanton", price: 150, stock: 50 },
    distanceGm: 10,
    hold: { cargoScu: 46, loadedScu: 46, limitedBy: "hold" as const, investment: 4600, revenue: 6900, profit: 2300, profitPerScu: 50 },
  };
  const budgeted = budgetHold(route, 1000, 46);
  assert.equal(budgeted.hold.loadedScu, 10);
  const buyers = bestBuyers([route.sell], 46, 20);
  assert.equal(buyers[0]?.scu, 20);
  const trips = enRouteTrips([route], "Area18", "Lorville", 2);
  assert.equal(trips.length, 1);
  const grid = cargoGridFit("Cutlass Black", 8, 2);
  assert.equal(typeof grid.fits, "boolean");
});

test("hauling load order and reputation ladders use local 5.0 contracts", () => {
  const ordered = loadOrder(
    [
      { id: "1", title: "Second", pickup: "A", dropoff: "B", scu: 8, pay: 1000, loaded: false, delivered: false },
      { id: "2", title: "First", pickup: "A", dropoff: "A", scu: 4, pay: 800, loaded: false, delivered: false },
    ],
    16,
  );
  assert.equal(ordered[0]?.haul.dropoff, "A");
  const ladders = reputationLadders();
  assert.equal(ladders.length > 0, true);
  const mission = searchMissions({ page: 1 }).missions[0];
  assert.equal(Boolean(mission), true);
  const detail = getMission(mission!.uuid);
  const pay = missionPay(detail);
  assert.equal(pay.timeMinutes == null || pay.timeMinutes > 0, true);
});

test("Wikelo trades list missing items against stock", () => {
  const trades = listWikelo("Polaris");
  assert.equal(trades.length > 0, true);
  const missing = wikeloMissing(trades[0]!, { "Wikelo Favor": 1 });
  assert.equal(missing.some((item) => item.missing > 0), true);
});

test("a fresh refinery timer shows the full minute count", () => {
  assert.equal(refineryMinutesLeft(20 * 60_000, 20), 20);
  assert.equal(refineryMinutesLeft(20 * 60_000 + 1_500, 20), 20);
  assert.equal(refineryMinutesLeft(19 * 60_000 + 1, 20), 20);
  assert.equal(refineryMinutesLeft(0, 20), 0);
});

test("shop labels do not repeat a place that already names the terminal", () => {
  assert.equal(shopPlaceLabel("Pyro Gateway", "Pyro Gateway (Stanton)"), "Pyro Gateway (Stanton)");
  assert.equal(shopPlaceLabel("New Deal", "Lorville"), "New Deal · Lorville");
  assert.equal(shopPlaceLabel("Lorville", "Lorville"), "Lorville");
});

test("a saved telemetry passphrase stays in the local data folder and is not returned by the saved check", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "lodestar-pass-"));
  const previous = process.env.LODESTAR_DATA_DIR;
  process.env.LODESTAR_DATA_DIR = dir;
  try {
    assert.equal(await telemetryPassphraseSaved(), false);
    await saveTelemetryPassphrase("plain-pass");
    assert.equal(await telemetryPassphraseSaved(), true);
    assert.equal(await readTelemetryPassphrase(), "plain-pass");
    const saved = await readFile(path.join(dir, "telemetry-passphrase.json"), "utf8");
    assert.equal(saved.includes("plain-pass"), true);
    await clearTelemetryPassphrase();
    assert.equal(await telemetryPassphraseSaved(), false);
  } finally {
    if (previous === undefined) delete process.env.LODESTAR_DATA_DIR;
    else process.env.LODESTAR_DATA_DIR = previous;
    await rm(dir, { recursive: true, force: true });
  }
});

test("cockpit alerts name a missile warning and a low hull", () => {
  const alerts = cockpitAlerts({ ...demoTelemetry(), missileWarning: "major on", hull: 0.1 });
  assert.equal(alerts.some((alert) => alert.id === "missile"), true);
  assert.equal(alerts.some((alert) => alert.id === "hull"), true);
  assert.equal(normalizeGameKey("n"), "N");
  assert.equal(normalizeGameKey("mouse1"), null);
});

test("ship viewer maps telemetry names to official RSI pages", () => {
  assert.equal(matchCatalogShip("Drake Cutlass Black")?.name, "Drake Cutlass Black");
  assert.equal(resolveShipVisual("Cutlass Black").hull, "cargo");
  const cutlass = resolveShipVisual("Drake Cutlass Black");
  const aurora = resolveShipVisual("RSI Aurora Mk II");
  assert.equal(cutlass.model, "rsi-holoviewer");
  assert.equal(aurora.model, "rsi-holoviewer");
  assert.equal(cutlass.pageUrl, "https://robertsspaceindustries.com/en/pledge/ships/drake-cutlass/Cutlass-Black");
  assert.equal(aurora.pageUrl, "https://robertsspaceindustries.com/en/pledge/ships/aurora-mk-ii/Aurora-Mk-II");
  assert.notEqual(cutlass.pageUrl, aurora.pageUrl);
  const report = shipModelReport();
  assert.equal(report.standIns.length, 0);
  assert.equal(report.realModels.includes("Drake Cutlass Black"), true);
  assert.equal(report.realModels.length > 100, true);
  assert.equal(listCargoShips().length > 121, true);
});

test("linked tools name sites that block embedding", () => {
  assert.equal(embedModeFor("https://hardpoint.io/"), "iframe");
  assert.equal(embedModeFor("https://hangar.link/"), "iframe");
  assert.equal(embedModeFor("https://erkul.games/"), "blocked");
  assert.equal(embedModeFor("https://starcitizen.tools/"), "blocked");
  assert.equal(embedModeFor("https://robertsspaceindustries.com/"), "blocked");
  assert.equal(signatureTable().some((row) => row.ore === "Quantainium" && row.signature === 3170), true);
  assert.equal(listMiningPlaces("Lyria").some((place) => place.ores.some((ore) => ore.name === "Quantainium")), true);
  assert.equal(hologramFrameSrc("https://robertsspaceindustries.com/en/pledge/ships/drake-cutlass/Cutlass-Black"), "/en/pledge/ships/drake-cutlass/Cutlass-Black");
  const layout = parseCockpitLayout({ hiddenFlight: ["power"], locked: true });
  assert.deepEqual(toggleHidden(layout.hiddenFlight, "power"), []);
  assert.equal(defaultCockpitLayout().locked, false);
});

test("overlay state keeps click-through off by default and stores widget hotkeys", () => {
  const state = defaultOverlayState();
  assert.equal(state.clickThrough, false);
  assert.equal(state.widgets.every((widget) => widget.hotkey === ""), true);
});
