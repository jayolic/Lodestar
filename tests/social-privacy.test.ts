import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { formatHelpCall } from "../lib/party";

const SOCIAL_FILES = [
  "components/social-panel.tsx",
  "lib/party.ts",
  "lib/party-store.ts",
  "lib/session-log.ts",
];

test("social files stay on this computer and do not open a party relay", () => {
  for (const file of SOCIAL_FILES) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.equal(/fetch\s*\(/.test(source), false, `${file} must not fetch`);
    assert.equal(/XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection/.test(source), false, `${file} must not open a peer or relay`);
    assert.equal(/discord\.com|hooks\.slack|webhook/i.test(source), false, `${file} must not post the help call`);
  }
});

test("org browser stays a FleetYards view and does not share player telemetry", () => {
  const source = readFileSync(new URL("../components/org-browser.tsx", import.meta.url), "utf8");
  assert.match(source, /https:\/\/fleetyards\.net\//);
  assert.equal(/fetch\s*\(/.test(source), false);
  assert.equal(/telemetry|party data|location/i.test(source), false);
  assert.equal(/onHeadersReceived|X-Frame-Options|frame-ancestors/.test(source), false);
  const social = readFileSync(new URL("../components/social-panel.tsx", import.meta.url), "utf8");
  assert.match(social, /\["org", "Org"\]/);
  assert.match(social, /orgOpened/);
  const app = readFileSync(new URL("../components/lodestar-app.tsx", import.meta.url), "utf8");
  assert.match(app, /socialOpened/);
  const desktop = readFileSync(new URL("../electron/main.cjs", import.meta.url), "utf8");
  assert.match(desktop, /webviewTag: true/);
  assert.equal(/onHeadersReceived|webRequest/.test(desktop), false);
  const haul = readFileSync(new URL("../components/companion-panels.tsx", import.meta.url), "utf8");
  assert.match(haul, /\["stock", "Stock"\]/);
});

test("help call text is only the local place and tracked contract", () => {
  assert.equal(
    formatHelpCall("Port Olisar", "Carefully Clear Site"),
    "Need help\nPlace: Port Olisar\nContract: Carefully Clear Site",
  );
  assert.doesNotMatch(formatHelpCall("Port Olisar", "Carefully Clear Site"), /party|telemetry|http/i);
});
