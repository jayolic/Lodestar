import assert from "node:assert/strict";
import test from "node:test";
import { chromeIsOffscreen, restoreChromeBox, restoreChromeScroll, restoreWindowChrome } from "../lib/chrome-scroll";

test("restoreChromeScroll puts the window and document back at the top", () => {
  const calls: Array<[number, number]> = [];
  const documentElement = { scrollTop: 180, scrollLeft: 12 };
  const body = { scrollTop: 180, scrollLeft: 12 };
  restoreChromeScroll({
    scrollTo: (x, y) => calls.push([x, y]),
    documentElement,
    body,
    scrollingElement: documentElement,
  });
  assert.deepEqual(calls, [[0, 0]]);
  assert.equal(documentElement.scrollTop, 0);
  assert.equal(body.scrollTop, 0);
});

test("restoreChromeScroll calls scrollTo on the same object that owns it", () => {
  const calls: Array<[number, number]> = [];
  const root = {
    owner: "chrome",
    scrollTo(this: { owner: string }, x: number, y: number) {
      if (this.owner !== "chrome") throw new TypeError("Illegal invocation");
      calls.push([x, y]);
    },
    documentElement: { scrollTop: 40, scrollLeft: 4 },
    body: { scrollTop: 40, scrollLeft: 4 },
    scrollingElement: { scrollTop: 40, scrollLeft: 4 },
  };
  restoreChromeScroll(root);
  assert.deepEqual(calls, [[0, 0]]);
  assert.equal(root.documentElement.scrollTop, 0);
});

test("restoreWindowChrome resets the window and the document after a focus restore", () => {
  const calls: Array<[number, number]> = [];
  const documentElement = { scrollTop: 220, scrollLeft: 8 };
  const body = { scrollTop: 220, scrollLeft: 8 };
  restoreWindowChrome({
    scrollTo: (x, y) => calls.push([x, y]),
    document: { documentElement, body, scrollingElement: documentElement },
  });
  assert.deepEqual(calls, [[0, 0]]);
  assert.equal(documentElement.scrollTop, 0);
  assert.equal(body.scrollTop, 0);
});

test("chromeIsOffscreen is true only when the header has scrolled above the window", () => {
  assert.equal(chromeIsOffscreen(0), false);
  assert.equal(chromeIsOffscreen(-24), true);
  assert.equal(chromeIsOffscreen(null), false);
});

test("restoreChromeBox clears a shifted header so Show tabs can bring it back", () => {
  const chrome = { style: { transform: "translateY(-220px)", marginTop: "-40px", top: "-12px" } };
  restoreChromeBox(chrome);
  assert.equal(chrome.style.transform, "");
  assert.equal(chrome.style.marginTop, "");
  assert.equal(chrome.style.top, "");
});
