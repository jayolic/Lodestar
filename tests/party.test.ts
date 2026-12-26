import assert from "node:assert/strict";
import test from "node:test";
import { applyLogEvents } from "../lib/contracts";
import { parseGameLog } from "../lib/gamelog";
import { applyPartyEvents, EMPTY_PARTY, formatHelpCall, isGameId } from "../lib/party";
import { SAMPLE_GAME_LOG, SAMPLE_PARTY_LOG } from "../lib/sample-log";

test("party join, game id, leave, and disband stay in order", () => {
  const events = parseGameLog(`
${SAMPLE_PARTY_LOG}
<2026-12-25T18:10:00.000Z> NovaRider has left the party.
<2026-12-25T18:20:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Party Disbanded" [9] to queue.
`);
  assert.deepEqual(
    events.map((event) => event.type),
    ["party_joined", "contract_accepted", "party_joined", "party_left", "party_disbanded"],
  );
  const roster = applyPartyEvents(EMPTY_PARTY, events);
  assert.equal(roster.active, false);
  assert.equal(roster.members.length, 0);
  assert.equal(isGameId("200184422991"), true);
  assert.equal(isGameId("NovaRider"), false);
});

test("a contract accepted during a party is marked and not auto-accepted later", () => {
  const events = parseGameLog(SAMPLE_PARTY_LOG);
  const contracts = applyLogEvents([], events, "sample", EMPTY_PARTY);
  assert.equal(contracts.length, 1);
  assert.equal(contracts[0]?.duringParty, true);
  assert.equal(contracts[0]?.title, "Carefully Clear Site");
  const solo = applyLogEvents([], parseGameLog(SAMPLE_GAME_LOG), "sample", EMPTY_PARTY);
  assert.equal(solo.length, 1);
  assert.equal(solo[0]?.title, "Additional Resources For Research");
  assert.equal(solo.every((contract) => contract.duringParty !== true), true);
});

test("help call copies place and tracked contract", () => {
  assert.equal(
    formatHelpCall("Port Olisar", "Carefully Clear Site"),
    "Need help\nPlace: Port Olisar\nContract: Carefully Clear Site",
  );
  assert.match(formatHelpCall(null, null), /not known yet/);
});

test("queue echo of a party join is ignored", () => {
  const events = parseGameLog(
    '<2026-12-25T18:00:00.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "NovaRider has joined the party.: " [80]',
  );
  assert.equal(events.length, 0);
});
