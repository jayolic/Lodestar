import assert from "node:assert/strict";
import test from "node:test";
import { parseGameLog } from "../lib/gamelog";
import {
  EMPTY_WATCH,
  firstLogLine,
  readLogAdvance,
  shouldResetLogWatch,
  splitCompleteLines,
} from "../lib/log-watch";

const HEADER_A =
  '<2026-12-24T18:00:00.000Z> Log started on Chromium x64. BackupNameAttachment=" Build(51942)"';
const HEADER_B =
  '<2026-12-24T19:10:00.000Z> Log started on Chromium x64. BackupNameAttachment=" Build(51942)"';

function logFile(header: string, body: string): Blob {
  return new Blob([`${header}\n${body}`], { type: "text/plain" });
}

test("holds a partial trailing Game.log line until it is finished", () => {
  const partial = splitCompleteLines(
    'Added notification "Received Blueprint: Arclight Pistol: " [19] to queue.\nAdded notification "Received Blueprint: Arc',
  );
  assert.equal(
    partial.complete,
    'Added notification "Received Blueprint: Arclight Pistol: " [19] to queue.\n',
  );
  assert.equal(partial.rest, 'Added notification "Received Blueprint: Arc');
});

test("a chunk that already ends on a newline has no remainder", () => {
  const split = splitCompleteLines("Contract Accepted line\n");
  assert.equal(split.complete, "Contract Accepted line\n");
  assert.equal(split.rest, "");
});

test("detects a replaced Game.log from the session header", () => {
  assert.equal(firstLogLine(`${HEADER_A}\nmore`), HEADER_A);
  assert.equal(
    shouldResetLogWatch(
      { offset: 80_000, header: HEADER_A, remainder: "" },
      { size: 120_000, header: HEADER_B },
    ),
    true,
  );
  assert.equal(
    shouldResetLogWatch(
      { offset: 80_000, header: HEADER_A, remainder: "" },
      { size: 90_000, header: HEADER_A },
    ),
    false,
  );
});

test("replays a rotated Game.log from the start even when the new file is larger", async () => {
  const previous = `${HEADER_A}\n<old> Added notification "Contract Accepted:  Carefully Clear Site: " [12] to queue.\n`;
  const nextBody =
    '<2026-12-24T19:10:02.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  Additional Resources For Research: " [13] to queue.\n';
  const nextFile = logFile(HEADER_B, nextBody + "x".repeat(previous.length));

  const first = await readLogAdvance(logFile(HEADER_A, previous.slice(HEADER_A.length + 1)), EMPTY_WATCH);
  assert.equal(first.cursor.header, HEADER_A);
  assert.ok(first.cursor.offset > 0);

  const rotated = await readLogAdvance(nextFile, first.cursor);
  const events = parseGameLog(rotated.text);
  assert.equal(events[0]?.type, "contract_accepted");
  assert.equal(events[0]?.type === "contract_accepted" && events[0].title, "Additional Resources For Research");
  assert.equal(rotated.cursor.header, HEADER_B);
});

test("does not drop a blueprint receipt split across two polls", async () => {
  const header = HEADER_A;
  const start =
    '<2026-12-24T18:22:49.220Z> [Notice] <SHUDEvent_OnNotification> Added notification "Received Blueprint: Arclight Pistol: " [19] to queue.\n';
  const partial =
    '<2026-12-24T18:23:01.000Z> [Notice] <SHUDEvent_OnNotification> Added notification "Received Blueprint: P4-AR';
  const finished = ' Rifle: " [20] to queue.\n';

  const first = await readLogAdvance(logFile(header, start + partial), EMPTY_WATCH);
  assert.equal(parseGameLog(first.text).length, 1);
  assert.equal(first.cursor.remainder.includes("P4-AR"), true);

  const second = await readLogAdvance(logFile(header, start + partial + finished), first.cursor);
  const events = parseGameLog(second.text);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.type === "blueprint" && events[0].name, "P4-AR Rifle");
  assert.equal(second.cursor.remainder, "");
});

test("flushes a final Game.log line that never received a trailing newline", async () => {
  const body =
    '<2026-12-24T18:22:49.220Z> [Notice] <SHUDEvent_OnNotification> Added notification "Received Blueprint: Arclight Pistol: " [19] to queue.';
  const file = logFile(HEADER_A, body);
  const first = await readLogAdvance(file, EMPTY_WATCH);
  assert.equal(parseGameLog(first.text).some((event) => event.type === "blueprint"), false);
  assert.equal(first.cursor.remainder.includes("Arclight Pistol"), true);

  const second = await readLogAdvance(file, first.cursor);
  const events = parseGameLog(second.text);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.type === "blueprint" && events[0].name, "Arclight Pistol");
  assert.equal(second.cursor.remainder, "");
});
