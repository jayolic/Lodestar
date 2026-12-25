const fs = require("node:fs");

const HEADER_BYTES = 2048;
const EMPTY_WATCH = { offset: 0, header: "", remainder: "" };

function firstLogLine(text) {
  const newline = text.search(/\r?\n/);
  return newline === -1 ? text : text.slice(0, newline);
}

function splitCompleteLines(text) {
  if (!text) return { complete: "", rest: "" };
  if (text.endsWith("\n") || text.endsWith("\r")) return { complete: text, rest: "" };
  const newline = Math.max(text.lastIndexOf("\n"), text.lastIndexOf("\r"));
  if (newline === -1) return { complete: "", rest: text };
  return { complete: text.slice(0, newline + 1), rest: text.slice(newline + 1) };
}

function shouldResetLogWatch(cursor, next) {
  if (next.size < cursor.offset) return true;
  if (cursor.header && next.header && cursor.header !== next.header) return true;
  return false;
}

function readFileSlice(filePath, start, length) {
  if (length <= 0) return Buffer.alloc(0);
  const buffer = Buffer.alloc(length);
  const fd = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd, buffer, 0, length, start);
  } finally {
    fs.closeSync(fd);
  }
  return buffer;
}

function readLogAdvance(filePath, cursor = EMPTY_WATCH) {
  const stat = fs.statSync(filePath);
  const header = firstLogLine(readFileSlice(filePath, 0, Math.min(stat.size, HEADER_BYTES)).toString("utf8"));
  const reset = shouldResetLogWatch(cursor, { size: stat.size, header });
  const offset = reset ? 0 : cursor.offset;
  const remainder = reset ? "" : cursor.remainder;

  if (stat.size === offset) {
    if (!remainder) {
      return { reset, text: "", cursor: { offset, header, remainder: "" } };
    }
    return { reset, text: remainder, cursor: { offset, header, remainder: "" } };
  }

  const chunk = remainder + readFileSlice(filePath, offset, stat.size - offset).toString("utf8");
  const split = splitCompleteLines(chunk);
  return {
    reset,
    text: split.complete,
    cursor: { offset: stat.size, header, remainder: split.rest },
  };
}

module.exports = {
  EMPTY_WATCH,
  firstLogLine,
  readLogAdvance,
  shouldResetLogWatch,
  splitCompleteLines,
};
