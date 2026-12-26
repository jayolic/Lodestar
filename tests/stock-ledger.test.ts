import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Stock is a Haul submenu and the aUEC ledger is a Trade submenu, both still typed by hand", async () => {
  const app = await readFile(new URL("../components/lodestar-app.tsx", import.meta.url), "utf8");
  const panels = await readFile(new URL("../components/companion-panels.tsx", import.meta.url), "utf8");
  assert.equal(app.includes('["stock", "stock"'), false);
  assert.equal(app.includes('panel === "stock"'), false);
  assert.match(panels, /\["stock", "Stock"\]/);
  assert.match(app, /\["ledger", "Ledger"\]/);
  assert.match(panels, /Lodestar does not read inventory from the game/);
  assert.match(panels, /Lodestar does not read the wallet from the game/);
  const inventory = panels.slice(panels.indexOf("export function InventoryPanel"), panels.indexOf("export function LedgerPanel"));
  const ledger = panels.slice(panels.indexOf("export function LedgerPanel"), panels.indexOf("export function TradePlanPanel"));
  assert.equal(inventory.includes("fetch("), false);
  assert.equal(ledger.includes("fetch("), false);
  assert.equal(/telemetry|Game\.log|\/api\//.test(inventory), false);
  assert.equal(/telemetry|Game\.log|\/api\//.test(ledger), false);
});
