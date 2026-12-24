# Chartroom

Chartroom is a personal Star Citizen companion for Alpha 5.0. It keeps a starmap, blueprint catalog, and the drop odds for contracts you have accepted in one place. An overlay window can sit above the game so you do not have to alt-tab for the odds.

It is an independent fan tool. It is not affiliated with Cloud Imperium Games or Roberts Space Industries, and it is not Stelliverse.

## What it shows

- A starmap of the galaxy view plus Stanton, Pyro, and Nyx, with planets, moons, stations, jump gates, and optional outposts.
- Blueprint contracts from the 5.0 game files, including the pool and the roll chance.
- Personal odds for each accepted contract. A pool rolls at the chance listed in the game data. Inside a pool, every blueprint you do not already own has the same weight. A blueprint you already own is not awarded again, so the remaining odds go up.
- Your owned blueprints, stored in this browser.
- A tools deck for Erkul, Hardpoint, SPViewer, UEX Corp, SC Trade Tools, CStone, SCMDB, and other community sites, plus live UEX buy and sell prices for a commodity.
- Optional ship telemetry: location, tracked contract, speed, shields, hull, and quantum travel. Telemetry is read-only.

## Use it with the game

Star Citizen writes `Game.log` in the channel folder, usually:

`Roberts Space Industries\StarCitizen\LIVE\Game.log`

In Chrome or Edge, open **Game.log** and choose **Watch LIVE folder**. Chartroom reads that file and nothing else. Contract accepts, completions, and `Received Blueprint` lines update the companion. The log never leaves your computer.

You can also open a single `Game.log`, or track a contract by hand from the list. **Load sample session** plays a short pretend log against the 5.0 contract data.

**Overlay** opens a small always-on-top window in Chrome or Edge. Use borderless windowed mode. A browser cannot draw over exclusive fullscreen. **Compact** keeps the accepted-contract odds readable on a second screen.

## Ship telemetry

Telemetry is off until you connect it.

1. In Star Citizen, open Options, then Comms, FOIP, VR & Head Tracking.
2. Set Game Telemetry to Yes. Leave Game Telemetry Actions off.
3. Copy the Game Telemetry Passphrase.
4. Run Chartroom on that same computer and open **Ship**.
5. Paste the passphrase and choose Connect.

The hosted page cannot see the game on your computer. Telemetry works only while this app is running locally, because the game listens on `127.0.0.1:2942`. Chartroom reads the stream and does not trigger game actions.

## Data

Mission pools, drop chances, blueprints, and starmap positions come from the Alpha 5.0 game files, build `5.0.205.51942`, extracted 24 Dec 2026. The launcher live build is `5.0.0-LIVE`. A few Nyx bodies, including Nyx II, Nyx III, and Delamar, have no position in that extract, so they are omitted from the map. Contract titles the extract left blank were filled from the Star Citizen Wiki where that wiki still had the contract.

Commodity prices come from the [UEX Corp API](https://uexcorp.space/api/documentation/). Those numbers are player reports. Other community tools open on their own sites.

## Run locally

```bash
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:43147](http://127.0.0.1:43147).

```bash
npm run build
npm start
```

Rebuild the 5.0 snapshot with `node scripts/build-patch-data.mjs`.

## Checks

```bash
npm test
npm run lint
```
