import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { COMMUNITY_TOOLS } from "../lib/tools";

test("tools links include Spectrum and Issue Council with a description on every link", () => {
  const spectrum = COMMUNITY_TOOLS.find((tool) => tool.id === "spectrum");
  const council = COMMUNITY_TOOLS.find((tool) => tool.id === "issue-council");
  assert.equal(spectrum?.name, "Spectrum");
  assert.equal(spectrum?.summary, "for when you want to cry about something");
  assert.equal(spectrum?.href, "https://robertsspaceindustries.com/spectrum/community/SC");
  assert.equal(council?.name, "RSI Issue Council");
  assert.equal(council?.href, "https://issue-council.robertsspaceindustries.com/");
  assert.equal(
    COMMUNITY_TOOLS.every((tool) => tool.summary.trim().length > 0 && tool.href.startsWith("https://")),
    true,
  );
});

test("desktop tool links open Lodestar windows that can be restored", () => {
  const desktop = readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
  const linked = readFileSync(new URL("../components/linked-tool.tsx", import.meta.url), "utf8");
  assert.match(linked, /openToolWindow/);
  assert.match(desktop, /minimizable: true/);
  assert.match(desktop, /maximizable: true/);
  assert.match(desktop, /restore-lodestar-window/);
  assert.match(desktop, /Restore \$\{item\.title\}/);
  assert.match(desktop, /toolWindowAlive/);
  assert.match(desktop, /getNativeWindowHandle/);
  assert.match(desktop, /nativeToolWindowPresent/);
  assert.match(desktop, /xwininfo/);
  assert.match(desktop, /showToolWindow/);
  assert.match(desktop, /!window\.isVisible\(\)/);
  assert.match(desktop, /window\.on\("close"/);
  assert.equal(/shell\.openExternal\(url\)/.test(desktop) && /open-tool-window/.test(desktop), true);
  assert.equal(desktop.includes("onHeadersReceived"), false);
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /overflow:\s*hidden/);
  const tools = readFileSync(new URL("../components/tools-panel.tsx", import.meta.url), "utf8");
  assert.match(tools, /desktop \? null/);
  assert.match(tools, /Known embed blocks/);
});
