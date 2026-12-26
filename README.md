# Lodestar

Lodestar is a personal Star Citizen desktop companion for Alpha 5.0. Download it, run it on the same computer as the game, and keep a starmap, blueprint catalog, and the drop odds for accepted contracts beside Star Citizen. An overlay window stays above the game so you do not have to alt-tab for the odds.

It is an independent fan tool. It is not affiliated with Cloud Imperium Games or Roberts Space Industries, and it is not Stelliverse. RSI does not endorse this app, and using it cannot be guaranteed to keep an account safe.

## What it shows

- A starmap of the galaxy view plus Stanton, Pyro, and Nyx, with pictures of the planets and moons. Click a planet to place its moons around it, then click a moon to open the locations on it, including cities, stations, and outposts from the 5.0 game files. Hide the map to give the rest of the window the full width, and show it again from the header. Your own position follows Game.log, and ship telemetry when that is connected. Planet and moon pictures come from the Star Citizen Wiki through api.star-citizen.wiki.
- Blueprint contracts from the 5.0 game files, including the pool and the roll chance.
- Blueprint odds under each accepted contract. A pool rolls at the chance listed in the game data. Inside a pool, every blueprint you do not already own has the same weight. A blueprint you already own is not awarded again, so the remaining odds go up. A completed contract, or a log contract left over after Game.log starts a new session, drops off.
- Your owned blueprints, stored on this computer.
- Trade routes from UEX buy and sell prices, terminals, and distances. Search buy and sell locations, pick a ship from the list or by typing its name, and see which route pays more for that cargo hold. Choosing a suggested route draws it on the starmap. A trade plan under that board adds a budget, the best buyer for cargo already held, an origin-to-destination trip, and cargo-grid fit.
- Crafting recipes from the 5.0 blueprint catalog: ingredients, craft time, material quality, and a craft-plan checklist.
- An item and shop finder that asks UEX who sells an item, ship, or component, at what price, and where.
- Mining and salvage modeled on Motherlode without a Motherlode account: ore locations, signature lookup, typed rock-scan help, laser advice, local refinery timers, and a salvage reference. Lodestar does not scrape another player's screen.
- Hauling contracts with an accepted haul list, drop-offs, and a load order against the ship hold. Inventory by location and in-transit cargo sit on the Haul Stock submenu. You type those items yourself.
- Trade routes, plus an aUEC ledger on the Trade Ledger submenu. You type income and spend yourself.
- Reputation ladders by faction, plus mission pay and duration when the wiki snapshot has them. Contract lookup still shows the reputation rank a contract requires.
- Surface navigation from a Star Citizen `/showlocation` clipboard line: nearest body, heading, distance, and arrival height.
- Wikelo trades measured against stock. Contested-zone routes for the executive hangar boards are on the Exec Hangars tab.
- Social: the current party from Game.log, contracts accepted while that party was active, and a help call that copies your own place and tracked contract to the clipboard. Names stay on this computer. A member known only by a game id is labeled that way. Org opens FleetYards in a Lodestar browser view, with back, reload, and the current address. Sign in with Citizen iD can leave FleetYards inside that same view. Lodestar does not accept shared contracts, post to Discord, upload the help call, run a party server, strip FleetYards framing headers, or show other players' live places.
- A tools deck for Erkul, Hardpoint, SPViewer, UEX Corp, SC Trade Tools, CStone, SCMDB, Spectrum, RSI Issue Council, and other community sites, plus live UEX buy and sell prices for a commodity. Each link has a short description and opens in a Lodestar browser window on the desktop app, not in a separate browser.
- Optional ship telemetry: location, tracked contract, speed, heading, hull, shields, fuel, and which ship systems are powered. Lodestar reads the stream and does not call telemetry actions. The Ship tab is an instrument board plus the official RSI hologram. It does not show a cargo card, because the API does not report cargo load.
- A cockpit for flight, on-foot vitals, contracts, mining, blueprints, and alerts. Flight shows the official RSI hologram for the ship telemetry names. Drag the hologram to rotate it. Lodestar does not download the ship mesh. Controls press the key you type from your own Star Citizen binds. A phone or second screen can open a look-only cockpit on the home network.
- Executive hangars: whether the Pyro hangars are open or closed, a visual of the five green and red lights, the ships they can award, the community odds where those odds differ, and links to the executive hangar and contested zone guides. An opening alert can show an on-screen widget that closes itself after 10 seconds. The lights in the hangar are the authority if the community timer disagrees.
- A Spotify overlay widget that shows the current song and can play, pause, and skip. It uses Spotify's official Web API and a user login. Playback control needs Spotify Premium and an open Spotify device. Lodestar does not include Discord.

## Install and run

On Windows, download [Lodestar 0.1.25](https://github.com/jayolic/Lodestar/releases/tag/v0.1.25), extract `Lodestar-0.1.25-windows.zip`, and run `Lodestar.exe`. Quit Lodestar from the tray before starting the new exe.

Press **F6** to open the overlay editor. Press **F7** to open the main Lodestar window when it is closed or hidden. If the main window is already open, **F7** minimizes it. F6 and F7 work while Star Citizen is focused, including borderless mode. On packaged Windows, Lodestar starts the F6/F7 keyboard hook from a real file outside `app.asar`, because PowerShell cannot run that script from inside the archive. From the editor you can show, hide, or minimize each widget, lock the layout, turn on click-through while flying, and give a widget an F8–F12 hotkey. F6 and F7 stay the overlay and main-window keys. Drag a widget by its title. Each widget is its own small window, so the desktop and the game stay reachable around them. When click-through is on and the overlay editor is closed, clicks pass through the widgets to the game. Closing the main window keeps Lodestar running for the overlay. Use **Open main window**, **F7**, or the Lodestar tray icon to bring the main window back. Use **Quit Lodestar** in the overlay editor or the tray menu to exit.

Star Citizen writes `Game.log` in the channel folder, usually:

`Roberts Space Industries\StarCitizen\LIVE\Game.log`

Lodestar finds that file and reads it automatically, including installs on other drives. There is no Game.log tab. Reading stays on by default, and **Settings** has the switch that turns it off. If the file is somewhere else, open **Settings** and choose **Watch LIVE folder** or **Open Game.log**. Lodestar only reads the file while the app is open. Contract accepts, completions, `Received Blueprint` lines, party join and leave, and the place you are in update the companion. The log never leaves your computer.

You can also track a contract by hand from the list. **Load sample session** in Settings plays a short pretend log against the 5.0 contract data.

On startup, Lodestar reads the version installed on the PC and checks the public GitHub release for `jayolic/Lodestar` in the background. There is no checking screen. If a newer version exists, Lodestar asks whether to update or keep the current version. Keeping the current version leaves that copy installed. **Settings** can run the same check. The app does not store a GitHub token.

**Settings** also changes the UI color, the text size, and the language. Text size stays small, default, or large so the labels still fit the window. Languages are English, German, French, Chinese, Japanese, Spanish, and Russian. English is the default.

**Overlay** opens the widget editor and places the enabled widgets above the game. Use borderless windowed mode. Exclusive fullscreen hides every overlay, including this one. **Compact** keeps the accepted-contract odds readable on a second screen.

Spotify login uses Authorization Code with PKCE, so Lodestar does not keep a Spotify client secret. Lodestar includes a Spotify Client ID, so Connect Spotify can start the sign-in without a paste. The desktop app listens for the login on `http://127.0.0.1:43821/spotify/callback` and that address returns a page. If port 43821 is already taken, Lodestar listens on another local port and the login redirect uses that port. A different Client ID can be entered in the Spotify widget, and Lodestar saves that replacement in the local data folder. The login and tokens stay on this computer, outside the Lodestar install. Play, pause, previous, and next control the Spotify device that is already open.

## Roberts Space Industries terms

Lodestar is built to stay inside the published RSI rules. It does not inject into the game process, read game memory, change game files, or ask for an RSI account password. Cockpit controls press the key the player types from their own binds. They do not rewrite the controls file.

Ship telemetry uses the official Telemetry API on `127.0.0.1:2942`. That API is published for companion apps. Lodestar reads the stream. It does not call `TriggerGameAction` or `ListTriggerableActions`. Leave Game Telemetry Actions off.

Game.log reading and the always-on-top overlay are separate from that API. RSI Support has said third-party overlays and companion tools are not endorsed or sanctioned, and the Fandom FAQ says unauthorized tools can lead to account action. Those parts are optional. You can use the starmap, contract list, and manual tracking without them.

The contract and starmap snapshot was extracted from Star Citizen game data. RSI owns that content. Planet and moon pictures are Star Citizen Wiki location images, credited to api.star-citizen.wiki. This app is free and non-commercial.

No one can promise that an RSI account will never be banned. RSI decides enforcement under its Terms of Service.

## Ship telemetry

The official Alpha 5.0 Telemetry API requires the Game Telemetry Passphrase on every call. Lodestar cannot turn telemetry on without it. After you connect once, Lodestar saves that passphrase in the local data folder and reconnects on the next launch. The Ship tab says a passphrase is saved. It does not show the passphrase again. Replace or Clear changes that saved value.

1. In Star Citizen, open Options, then Comms, FOIP, VR & Head Tracking.
2. Set Game Telemetry to Yes. Leave Game Telemetry Actions off.
3. Copy the Game Telemetry Passphrase.
4. Run Lodestar on that same computer and open **Ship**.
5. Paste the passphrase and choose Connect.

The Ship tab shows the current ship, speed, heading, hull, shields, hydrogen, quantum fuel, landed state, and which ship systems are powered. Drag the official RSI hologram to rotate it. The API does not send discrete damage events, cargo load, or power-distribution percentages. If alt-tab hides the header or tab strip, Lodestar puts them back, and **Show tabs** brings them back if they are still off screen.

Telemetry works only while Lodestar is running on the same computer as Star Citizen, because the game listens on `127.0.0.1:2942`. Lodestar reads the stream and does not trigger game actions. The look-only cockpit page can be opened from a phone on the same home network. That page cannot press keys or read the saved passphrase.

## Data

Mission pools, drop chances, blueprints, and starmap positions come from the Alpha 5.0 game files, build `5.0.205.51942`, extracted 24 Dec 2026. The launcher live build is `5.0.0-LIVE`. A few Nyx bodies, including Nyx II, Nyx III, and Delamar, have no position in that extract, so they are omitted from the map. Contract titles the extract left blank were filled from the Star Citizen Wiki where that wiki still had the contract.

Commodity prices, terminals, and route distances come from the [UEX Corp API](https://uexcorp.space/api/documentation/). Those numbers are player reports. Ship cargo SCU comes from the same 5.0 game-file extract as the starmap. Community tools open in a Lodestar browser window on the desktop app. A minimized Lodestar window stays listed in the main window and the tray so it can be restored.

## Build from source

```bash
npm install
npm run desktop
```

`npm run desktop` opens the Lodestar window. To make the Windows download:

```bash
npm run dist:win
```

The zip is written to `dist/Lodestar-0.1.25-windows.zip`. The published download is on the [GitHub release](https://github.com/jayolic/Lodestar/releases/tag/v0.1.25).

Rebuild the 5.0 snapshot with `node scripts/build-patch-data.mjs`. Ship cargo lives in `data/ships-5.0.json`, taken from `capabilities.cargo_scu` in the 5.0 ship dump, and from the cargo-grid SCU when a ship record left `cargo_scu` empty. The trade ship list also includes cargo ships from `data/ship-grids-5.0.json` when that UEX snapshot has a hold the 5.0 extract left out.

## Checks

```bash
npm test
npm run lint
```
