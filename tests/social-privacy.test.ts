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

test("help call text is only the local place and tracked contract", () => {
  assert.equal(
    formatHelpCall("Port Olisar", "Carefully Clear Site"),
    "Need help\nPlace: Port Olisar\nContract: Carefully Clear Site",
  );
  assert.doesNotMatch(formatHelpCall("Port Olisar", "Carefully Clear Site"), /party|telemetry|http/i);
});
