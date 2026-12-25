"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadCompanion, saveCompanion, type CompanionState } from "@/lib/companion-store";
import { rankLabel, refineryMinutesLeft } from "@/lib/mining";

const TABS = [
  ["locations", "Locations"],
  ["places", "Places"],
  ["signatures", "Signatures"],
  ["scan", "Scan"],
  ["loadout", "Loadout"],
  ["gear", "Gear"],
  ["refinery", "Refinery"],
  ["salvage", "Salvage"],
  ["prices", "Prices"],
] as const;

type MineTab = (typeof TABS)[number][0];

type OreRow = {
  name: string;
  signature: number | null;
  kind: string;
  systems: string[];
  locations: {
    name: string;
    system: string;
    type: string | null;
    parent: string | null;
    spawnPercent: number | null;
    qualityMin: number | null;
    qualityMax: number | null;
    resistance: number | null;
    instability: number | null;
  }[];
};

type PlaceRow = {
  name: string;
  system: string;
  type: string | null;
  parent: string | null;
  ores: { name: string; spawnPercent: number | null; kind: string }[];
};

function useCompanion() {
  const [state, setState] = useState<CompanionState>(() => loadCompanion());
  useEffect(() => {
    const reload = () => setState(loadCompanion());
    window.addEventListener("storage", reload);
    window.addEventListener("lodestar-companion", reload);
    return () => {
      window.removeEventListener("storage", reload);
      window.removeEventListener("lodestar-companion", reload);
    };
  }, []);
  function update(next: CompanionState) {
    saveCompanion(next);
    setState(next);
  }
  return [state, update] as const;
}

export function MinePanel() {
  const [tab, setTab] = useState<MineTab>("locations");
  const [query, setQuery] = useState("Quantainium");
  const [placeQuery, setPlaceQuery] = useState("Lyria");
  const [signature, setSignature] = useState("3170");
  const [mass, setMass] = useState("");
  const [resistance, setResistance] = useState("35");
  const [instability, setInstability] = useState("120");
  const [ship, setShip] = useState("Prospector");
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);
  const [state, update] = useCompanion();
  const [now, setNow] = useState(() => Date.now());
  const [ore, setOre] = useState("Quantainium");
  const [scu, setScu] = useState("8");
  const [minutes, setMinutes] = useState("20");
  const [method, setMethod] = useState("Dinyx Solventation");
  const [station, setStation] = useState("ARC-L1");
  const [priceQuery, setPriceQuery] = useState("Quantainium");
  const [prices, setPrices] = useState<{
    name: string;
    buys: { terminal: string; place: string; priceBuy: number }[];
    sells: { terminal: string; place: string; priceSell: number }[];
  } | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({
      q: tab === "places" ? placeQuery : query,
      ore: query,
      signature,
      mass,
      resistance,
      instability,
      ship,
    });
    void fetch(`/api/mining?${params.toString()}`)
      .then((response) => response.json())
      .then(setPayload);
  }, [query, placeQuery, signature, mass, resistance, instability, ship, tab]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (tab !== "prices") return;
    const handle = window.setTimeout(() => {
      setPriceError(null);
      void fetch(`/api/trade?commodity=${encodeURIComponent(priceQuery)}`)
        .then((response) => response.json())
        .then((body) => {
          if (body.error) {
            setPrices(null);
            setPriceError(body.error);
            return;
          }
          const lookup = body.lookup as
            | {
                commodity?: { name: string };
                buys?: { terminal: string; place: string; priceBuy: number }[];
                sells?: { terminal: string; place: string; priceSell: number }[];
              }
            | null;
          if (!lookup) {
            setPrices(null);
            setPriceError("UEX has no price sheet for that name. Try the UEX commodity name, such as Quantainium.");
            return;
          }
          setPrices({
            name: lookup.commodity?.name ?? priceQuery,
            buys: lookup.buys ?? [],
            sells: lookup.sells ?? [],
          });
        })
        .catch(() => {
          setPrices(null);
          setPriceError("UEX prices are unavailable.");
        });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [priceQuery, tab]);

  const ores = useMemo(() => (payload?.ores as OreRow[]) ?? [], [payload]);
  const places = (payload?.places as PlaceRow[]) ?? [];
  const hits = (payload?.signature as { ore: string; rocks: number; kind: string }[]) ?? [];
  const table = (payload?.signatures as { ore: string; signature: number; maxCluster: number; clusters: number[] }[]) ?? [];
  const advice = payload?.advice as { laser: string; modules: string[]; gadget: string; note: string; ore: string } | null;
  const scan = payload?.scan as { massNote?: string } | undefined;
  const meta = payload?.meta as
    | {
        source?: string;
        lasers?: { name: string; ship: string; power: string; note: string }[];
        modules?: { name: string; effect: string }[];
        gadgets?: { name: string; effect: string }[];
        methods?: { name: string; code: string; yield: number; cost: number; speed: number }[];
      }
    | undefined;
  const salvage = (payload?.salvage as { name: string; aka: string; how: string; note: string }[]) ?? [];
  const salvageShips = (payload?.salvageShips as { name: string; role: string; note: string }[]) ?? [];
  const selected = useMemo(() => ores.find((entry) => entry.name.toLowerCase() === query.trim().toLowerCase()) ?? ores[0] ?? null, [ores, query]);

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">
        Mining and salvage uses Lodestar&apos;s local 5.0 snapshot and UEX prices. No Motherlode account is required. Type your own scan. Lodestar does not scrape another player&apos;s screen. Salvage is on its own submenu.
      </p>
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Mining sections">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`lodestar-mode ${tab === id ? "lodestar-mode-on" : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "locations" ? (
        <div className="space-y-3">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ore name" aria-label="Ore name" />
          <ul className="space-y-2">
            {ores.map((entry) => (
              <li key={entry.name} className="rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
                <button type="button" className="text-left" onClick={() => setQuery(entry.name)}>
                  {entry.name}
                  {entry.signature ? ` · signature ${entry.signature}` : ""}
                  <span className="text-xs text-cyan-50/55"> · {entry.kind} · {entry.systems.join(", ")}</span>
                </button>
                <ul className="mt-1 space-y-0.5 text-xs text-cyan-50/65">
                  {entry.locations.map((location) => (
                    <li key={`${entry.name}-${location.system}-${location.name}`}>
                      {location.name} ({location.system}
                      {location.parent ? ` · ${location.parent}` : ""}
                      {location.spawnPercent != null ? ` · ${location.spawnPercent}%` : ""}
                      {location.resistance != null ? ` · resist ${location.resistance}` : ""}
                      {location.instability != null ? ` · instab ${location.instability}` : ""})
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "places" ? (
        <div className="space-y-3">
          <Input value={placeQuery} onChange={(event) => setPlaceQuery(event.target.value)} placeholder="Place, moon, or ore" aria-label="Mining place" />
          <ul className="space-y-2">
            {places.map((place) => (
              <li key={`${place.system}-${place.name}`} className="rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
                {place.name}
                <span className="block text-xs text-cyan-50/55">
                  {[place.system, place.type, place.parent].filter(Boolean).join(" · ")}
                </span>
                <span className="mt-1 block text-xs text-cyan-50/70">
                  {place.ores
                    .map((entry) => `${entry.name}${entry.spawnPercent != null ? ` ${entry.spawnPercent}%` : ""}`)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "signatures" ? (
        <div className="space-y-3">
          <Input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="Scanner signature" aria-label="Scanner signature" />
          {hits.length > 0 ? (
            <p className="text-sm text-cyan-50/80">
              Signature {signature}: {hits.map((hit) => `${hit.ore} ×${hit.rocks} (${hit.kind})`).join(", ")}
            </p>
          ) : (
            <p className="text-xs text-cyan-50/55">Type the number from your own scan. Ship rocks, ROC gems at 4000, and hand rocks at 3000 are in this table.</p>
          )}
          <ul className="space-y-1 text-xs">
            {table.map((row) => (
              <li key={row.ore} className="rounded-md border border-cyan-200/10 px-2 py-1">
                {row.ore} · {row.signature}
                <span className="text-cyan-50/55"> · clusters {row.clusters.join(", ")}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "scan" ? (
        <div className="space-y-3">
          <Input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="Scanner signature" aria-label="Scan signature" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Composition if the scan named it" aria-label="Scan composition" />
          <div className="grid gap-2 @xl:grid-cols-3">
            <Input value={mass} onChange={(event) => setMass(event.target.value)} placeholder="Mass" aria-label="Mass" />
            <Input value={resistance} onChange={(event) => setResistance(event.target.value)} placeholder="Resistance" aria-label="Resistance" />
            <Input value={instability} onChange={(event) => setInstability(event.target.value)} placeholder="Instability" aria-label="Instability" />
          </div>
          {scan?.massNote ? <p className="text-xs text-cyan-50/70">{scan.massNote}</p> : null}
          {hits.length > 0 ? (
            <p className="text-sm">
              Possible rocks: {hits.map((hit) => `${hit.ore} ×${hit.rocks}`).join(", ")}
            </p>
          ) : null}
          {selected ? (
            <p className="text-xs text-cyan-50/65">
              {selected.name} is listed in {selected.systems.join(", ")}. Open Locations for the spawn list.
            </p>
          ) : null}
        </div>
      ) : null}

      {tab === "loadout" ? (
        <div className="space-y-3">
          <div className="grid gap-2 @xl:grid-cols-2">
            <Input value={ship} onChange={(event) => setShip(event.target.value)} placeholder="Ship" aria-label="Mining ship" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ore" aria-label="Loadout ore" />
            <Input value={resistance} onChange={(event) => setResistance(event.target.value)} placeholder="Resistance" aria-label="Loadout resistance" />
            <Input value={instability} onChange={(event) => setInstability(event.target.value)} placeholder="Instability" aria-label="Loadout instability" />
          </div>
          {advice ? (
            <div className="rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
              <p>{advice.ore}</p>
              <p className="text-xs text-cyan-50/70">
                Laser {advice.laser}. Modules {advice.modules.join(", ")}. Gadget {advice.gadget}.
              </p>
              <p className="mt-1 text-xs text-cyan-50/60">{advice.note}</p>
            </div>
          ) : (
            <p className="text-xs text-cyan-50/55">Name an ore to get laser advice from the local snapshot.</p>
          )}
        </div>
      ) : null}

      {tab === "gear" ? (
        <div className="space-y-3 text-sm">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Lasers</p>
            <ul className="mt-1 space-y-1">
              {(meta?.lasers ?? []).map((laser) => (
                <li key={laser.name} className="rounded-md border border-cyan-200/10 px-2 py-1">
                  {laser.name} · {laser.ship} · {laser.power}
                  <span className="block text-xs text-cyan-50/60">{laser.note}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Modules</p>
            <ul className="mt-1 space-y-1 text-xs">
              {(meta?.modules ?? []).map((module) => (
                <li key={module.name}>
                  {module.name}: {module.effect}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Gadgets</p>
            <ul className="mt-1 space-y-1 text-xs">
              {(meta?.gadgets ?? []).map((gadget) => (
                <li key={gadget.name}>
                  {gadget.name}: {gadget.effect}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === "refinery" ? (
        <div className="space-y-3">
          <ul className="space-y-1 text-xs">
            {(meta?.methods ?? []).map((entry) => (
              <li key={entry.name} className="rounded-md border border-cyan-200/10 px-2 py-1">
                {entry.name} ({entry.code}) · yield {rankLabel(entry.yield)} · cost {rankLabel(entry.cost)} · speed {rankLabel(entry.speed)}
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-cyan-200/20 p-3 space-y-2">
            <p className="text-sm font-medium">Local work order</p>
            <div className="grid gap-2 @xl:grid-cols-2">
              <Input value={ore} onChange={(event) => setOre(event.target.value)} placeholder="Ore" />
              <Input value={scu} onChange={(event) => setScu(event.target.value)} placeholder="SCU" />
              <Input value={station} onChange={(event) => setStation(event.target.value)} placeholder="Station" />
              <Input value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder="Minutes" />
            </div>
            <select className="w-full rounded-md border border-cyan-200/20 bg-transparent px-2 py-1 text-sm" value={method} onChange={(event) => setMethod(event.target.value)}>
              {(meta?.methods ?? []).map((entry) => (
                <option key={entry.name} value={entry.name}>
                  {entry.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              onClick={() => {
                const started = Date.now();
                setNow(started);
                update({
                  ...state,
                  refinery: [
                    {
                      id: crypto.randomUUID(),
                      ore,
                      scu: Number(scu) || 0,
                      quality: null,
                      method,
                      station,
                      startedAt: new Date(started).toISOString(),
                      minutes: Number(minutes) || 1,
                      collected: false,
                    },
                    ...state.refinery,
                  ],
                });
              }}
            >
              Start timer
            </Button>
            <ul className="space-y-1 text-xs">
              {state.refinery.map((order) => {
                const readyAt = Date.parse(order.startedAt) + order.minutes * 60_000;
                const left = Math.max(0, readyAt - now);
                return (
                  <li key={order.id}>
                    {order.ore} · {order.scu} SCU · {order.method} at {order.station} · {order.collected ? "collected" : left === 0 ? "ready" : `${refineryMinutesLeft(left, order.minutes)} min left`}
                    {!order.collected ? (
                      <button
                        className="ml-2 underline"
                        onClick={() =>
                          update({
                            ...state,
                            refinery: state.refinery.map((item) => (item.id === order.id ? { ...item, collected: true } : item)),
                          })
                        }
                      >
                        Mark collected
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === "salvage" ? (
        <div className="space-y-3">
          <ul className="space-y-2 text-sm">
            {salvage.map((item) => (
              <li key={item.name} className="rounded-lg border border-cyan-200/15 px-3 py-2">
                {item.name} ({item.aka})
                <span className="block text-xs text-cyan-50/65">
                  {item.how}. {item.note}
                </span>
              </li>
            ))}
          </ul>
          <ul className="space-y-2 text-sm">
            {salvageShips.map((item) => (
              <li key={item.name} className="rounded-lg border border-cyan-200/15 px-3 py-2">
                {item.name} · {item.role}
                <span className="block text-xs text-cyan-50/65">{item.note}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "prices" ? (
        <div className="space-y-3">
          <Input value={priceQuery} onChange={(event) => setPriceQuery(event.target.value)} placeholder="Commodity name" aria-label="Commodity price" />
          {priceError ? <p className="text-xs text-amber-100">{priceError}</p> : null}
          {prices ? (
            <div className="space-y-2 text-sm">
              <p>{prices.name}</p>
              <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Terminals selling</p>
              <ul className="text-xs">
                {prices.sells.map((row) => (
                  <li key={`${row.terminal}-sell`}>
                    {row.terminal} · {row.place} · {row.priceSell.toLocaleString()} aUEC
                  </li>
                ))}
              </ul>
              <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Terminals buying</p>
              <ul className="text-xs">
                {prices.buys.map((row) => (
                  <li key={`${row.terminal}-buy`}>
                    {row.terminal} · {row.place} · {row.priceBuy.toLocaleString()} aUEC
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
