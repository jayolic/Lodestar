import assert from "node:assert/strict";
import test from "node:test";
import { hologramBodyText, hologramFrameCropped, hologramFrameFailed } from "../lib/hologram-frame";

test("hologram frame reads an empty body instead of throwing while the RSI document is still attaching", () => {
  assert.equal(hologramBodyText(null), "");
  assert.equal(hologramBodyText({}), "");
  assert.equal(hologramBodyText({ body: null }), "");
  assert.equal(hologramBodyText({ body: { innerText: "Ship Value" } }), "Ship Value");
});

test("hologram frame treats an RSI error page without a canvas as failed", () => {
  assert.equal(hologramFrameFailed("AN ERROR OCCURRED", false), true);
  assert.equal(hologramFrameFailed("AN ERROR OCCURRED", true), false);
  assert.equal(hologramFrameFailed("", false), false);
});

test("hologram frame crops only a sized canvas with the store chrome gone", () => {
  assert.equal(hologramFrameCropped("", 120), true);
  assert.equal(hologramFrameCropped("", 40), false);
  assert.equal(hologramFrameCropped("Technical specs", 120), false);
});
