export type LogWatchCursor = {
  offset: number;
  header: string;
  remainder: string;
};

export const EMPTY_WATCH: LogWatchCursor = {
  offset: 0,
  header: "",
  remainder: "",
};

const HEADER_BYTES = 2048;

export function firstLogLine(text: string): string {
  const newline = text.search(/\r?\n/);
  return newline === -1 ? text : text.slice(0, newline);
}

export function splitCompleteLines(text: string): { complete: string; rest: string } {
  if (!text) return { complete: "", rest: "" };
  if (text.endsWith("\n") || text.endsWith("\r")) return { complete: text, rest: "" };
  const newline = Math.max(text.lastIndexOf("\n"), text.lastIndexOf("\r"));
  if (newline === -1) return { complete: "", rest: text };
  return { complete: text.slice(0, newline + 1), rest: text.slice(newline + 1) };
}

export function shouldResetLogWatch(
  cursor: LogWatchCursor,
  next: { size: number; header: string },
): boolean {
  if (next.size < cursor.offset) return true;
  if (cursor.header && next.header && cursor.header !== next.header) return true;
  return false;
}

export async function readLogHeader(file: Blob): Promise<string> {
  const prefix = await file.slice(0, Math.min(file.size, HEADER_BYTES)).text();
  return firstLogLine(prefix);
}

export async function readLogAdvance(
  file: Blob,
  cursor: LogWatchCursor,
): Promise<{ cursor: LogWatchCursor; text: string }> {
  const header = await readLogHeader(file);
  const reset = shouldResetLogWatch(cursor, { size: file.size, header });
  const offset = reset ? 0 : cursor.offset;
  const remainder = reset ? "" : cursor.remainder;

  if (file.size === offset) {
    if (!remainder) {
      return { cursor: { offset, header, remainder: "" }, text: "" };
    }
    return { cursor: { offset, header, remainder: "" }, text: remainder };
  }

  const chunk = remainder + (await file.slice(offset).text());
  const split = splitCompleteLines(chunk);
  return {
    cursor: { offset: file.size, header, remainder: split.rest },
    text: split.complete,
  };
}
