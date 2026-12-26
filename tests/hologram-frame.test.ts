import assert from "node:assert/strict";
import test from "node:test";
import {
  hologramBodyText,
  hologramFrameCropped,
  hologramFrameFailed,
  hologramHostHeight,
  hologramShipBounds,
  hologramViewTransform,
} from "../lib/hologram-frame";
import { hologramCropScript } from "../lib/rsi-holo";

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
  assert.equal(hologramFrameCropped("   ", 120), true);
  assert.equal(hologramFrameCropped("", 40), false);
  assert.equal(hologramFrameCropped("Technical specs", 120), false);
  assert.equal(hologramFrameCropped("Variants Cutlass Black", 120), false);
});

test("hologram crop keeps the RSI orbit hitzone so click-drag can rotate the ship", () => {
  const script = hologramCropScript();
  assert.match(script, /m-orbitControlHitzone/);
  assert.match(script, /classList\.contains\("m-orbitControlHitzone"\)/);
  assert.match(script, /coverOrbit/);
  assert.match(script, /-isSelected/);
  assert.match(script, /hit\.style\.setProperty\("width", "100%", "important"\)/);
  assert.match(script, /data-rsi-component="Holoviewer"/);
  assert.match(script, /data-rsi-component="ShipDetailPage"/);
  assert.match(script, /primeViewer/);
  assert.match(script, /scrollIntoView/);
  assert.match(script, /node\.style\.minHeight = "0px"/);
});

test("hologram zoom keeps a large ship inside the host and enlarges a small ship", () => {
  assert.ok(hologramHostHeight(320) >= 520);
  const small = hologramViewTransform({
    hostW: 400,
    hostH: 420,
    focus: { x: 520, y: 300, w: 280, h: 180 },
  });
  const large = hologramViewTransform({
    hostW: 400,
    hostH: 420,
    focus: { x: 80, y: 40, w: 1280, h: 820 },
  });
  assert.ok(small.scale > large.scale);
  assert.ok(1280 * large.scale <= 400);
  assert.ok(820 * large.scale <= 420);
});

test("hologram ship bounds ignore the dark canvas around the hull", () => {
  const width = 80;
  const height = 60;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 22; y <= 37; y += 1) {
    for (let x = 28; x <= 51; x += 1) {
      const i = (y * width + x) * 4;
      pixels[i] = 80;
      pixels[i + 1] = 180;
      pixels[i + 2] = 210;
      pixels[i + 3] = 255;
    }
  }
  const bounds = hologramShipBounds(pixels, width, height);
  assert.ok(bounds);
  assert.ok(bounds.x <= 28);
  assert.ok(bounds.y <= 22);
  assert.ok(bounds.x + bounds.w >= 52);
  assert.ok(bounds.y + bounds.h >= 38);
  assert.ok(bounds.w < width);
  assert.ok(bounds.h < height);
});
