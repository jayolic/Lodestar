"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  loadCompanion,
  ledgerBalance,
  saveCompanion,
  stockByLocation,
  type CompanionState,
} from "@/lib/companion-store";
import { qualityEffect, type CraftRecipe } from "@/lib/craft";
import { loadOrder } from "@/lib/hauling";
import { refineryMinutesLeft } from "@/lib/mining";
import { displayTitle } from "@/lib/names";
import { shopPlaceLabel } from "@/lib/shop-label";
import { locateOnBody, parseShowLocation, surfaceNav } from "@/lib/showlocation";
import { wikeloMissing, type WikeloTrade } from "@/lib/verse";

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

export function CraftPanel() {
  const [query, setQuery] = useState("Arclight");
  const [recipes, setRecipes] = useState<CraftRecipe[]>([]);
  const [open, setOpen] = useState<CraftRecipe | null>(null);
  const [qualities, setQualities] = useState<Record<string, string>>({});
  const [shopping, setShopping] = useState<{ name: string; scu: number }[]>([]);
  const [state, update] = useCompanion();

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void fetch(`/api/craft?q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((payload) => setRecipes(payload.recipes ?? []));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    const ids = state.craftPlan.filter((item) => !item.done).map((item) => item.blueprintUuid);
    if (ids.length === 0) return;
    void fetch(`/api/craft?ids=${encodeURIComponent(ids.join(","))}`)
      .then((response) => response.json())
      .then((payload) => setShopping(payload.shopping ?? []));
  }, [state.craftPlan]);

  const quality = qualityEffect(
    (open?.ingredients ?? []).map((ingredient) => Number(qualities[ingredient.name])).filter((value) => Number.isFinite(value)),
  );

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">
        Recipes, ingredients, and craft time come from the 5.0 blueprint catalog. Tick a craft plan as you gather materials.
      </p>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a blueprint or material" />
      <ul className="space-y-2">
        {recipes.map((recipe) => (
          <li key={recipe.uuid} className="rounded-lg border border-cyan-200/15 px-3 py-2">
            <button className="text-left text-sm" onClick={() => setOpen(recipe)}>
              {recipe.name}
              <span className="block text-xs text-cyan-50/55">
                {[recipe.typeLabel, recipe.craftTimeLabel, `${recipe.ingredients.length} materials`].filter(Boolean).join(" · ")}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open ? (
        <div className="rounded-xl border border-cyan-200/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{open.name}</h3>
            <Button
              size="xs"
              onClick={() =>
                update({
                  ...state,
                  craftPlan: [
                    ...state.craftPlan,
                    { id: crypto.randomUUID(), blueprintUuid: open.uuid, name: open.name, done: false },
                  ],
                })
              }
            >
              Add to plan
            </Button>
          </div>
          <p className="mt-1 text-xs text-cyan-50/60">Craft time {open.craftTimeLabel ?? "not listed"}</p>
          <ul className="mt-2 space-y-2">
            {open.ingredients.map((ingredient) => (
              <li key={ingredient.name} className="flex items-center gap-2 text-xs">
                <span className="flex-1">
                  {ingredient.name} · {ingredient.quantityLabel}
                </span>
                <Input
                  className="h-8 w-24"
                  value={qualities[ingredient.name] ?? ""}
                  onChange={(event) => setQualities((current) => ({ ...current, [ingredient.name]: event.target.value }))}
                  placeholder="Quality"
                />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-cyan-50/70">{quality.note}</p>
          {quality.outputQuality != null ? <p className="mt-1 text-xs text-cyan-50/70">Expected craft quality {quality.outputQuality}</p> : null}
        </div>
      ) : null}
      {state.craftPlan.some((item) => !item.done) && shopping.length > 0 ? (
        <p className="text-xs text-cyan-50/70">
          Plan shopping list: {shopping.map((item) => `${item.name} ${item.scu} SCU`).join(" · ")}
        </p>
      ) : null}
      <div>
        <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Craft plan</p>
        {state.craftPlan.length === 0 ? <p className="mt-1 text-xs text-cyan-50/55">No crafts queued.</p> : null}
        <ul className="mt-2 space-y-1">
          {state.craftPlan.map((item) => (
            <li key={item.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.done}
                onChange={() =>
                  update({
                    ...state,
                    craftPlan: state.craftPlan.map((entry) => (entry.id === item.id ? { ...entry, done: !entry.done } : entry)),
                  })
                }
              />
              <span className={item.done ? "line-through text-cyan-50/45" : ""}>{item.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function FindPanel() {
  const [query, setQuery] = useState("Arclight");
  const [listings, setListings] = useState<{ kind: string; name: string; terminal: string; place: string; priceBuy: number; priceSell: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  async function search() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/find?q=${encodeURIComponent(query)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Shop search failed");
      setListings(payload.listings ?? []);
      setSearched(true);
    } catch (caught) {
      setListings([]);
      setSearched(true);
      setError(caught instanceof Error ? caught.message : "Shop search failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">Search an item, ship, or component. UEX reports who sells it, the price, and the shop location.</p>
      <div className="flex gap-2">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Item, ship, or component" />
        <Button size="sm" onClick={() => void search()}>
          Find
        </Button>
      </div>
      {loading ? <p className="text-xs text-cyan-50/55">Reading UEX shops…</p> : null}
      {error ? <p className="text-xs text-amber-100">{error}</p> : null}
      {searched && !loading && !error && listings.length === 0 ? (
        <p className="text-xs text-cyan-50/55">No shop lists that item, ship, or component.</p>
      ) : null}
      <ul className="space-y-2">
        {listings.map((listing, index) => (
          <li key={`${listing.terminal}-${listing.name}-${listing.place}-${index}`} className="rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
            {listing.name} · {listing.kind}
            <span className="block text-xs text-cyan-50/60">
              {shopPlaceLabel(listing.terminal, listing.place)}
              {listing.priceBuy ? ` · buy ${listing.priceBuy.toLocaleString()} aUEC` : ""}
              {listing.priceSell ? ` · sell ${listing.priceSell.toLocaleString()} aUEC` : ""}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MinePanel() {
  const [query, setQuery] = useState("Quantainium");
  const [signature, setSignature] = useState("3170");
  const [mass, setMass] = useState("");
  const [resistance, setResistance] = useState("");
  const [instability, setInstability] = useState("");
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);
  const [state, update] = useCompanion();
  const [now, setNow] = useState(() => Date.now());
  const [ore, setOre] = useState("Quantainium");
  const [scu, setScu] = useState("8");
  const [minutes, setMinutes] = useState("20");
  const [method, setMethod] = useState("Dinyx Solventation");
  const [station, setStation] = useState("ARC-L1");

  useEffect(() => {
    const params = new URLSearchParams({ q: query, ore: query, signature, mass, resistance, instability });
    void fetch(`/api/mining?${params.toString()}`)
      .then((response) => response.json())
      .then(setPayload);
  }, [query, signature, mass, resistance, instability]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const ores = (payload?.ores as { name: string; signature: number | null; locations: { name: string; system: string; spawnPercent: number | null }[] }[]) ?? [];
  const hits = (payload?.signature as { ore: string; rocks: number; kind: string }[]) ?? [];
  const advice = payload?.advice as { laser: string; modules: string[]; gadget: string; note: string } | null;
  const methods = ((payload?.meta as { methods?: { name: string }[] })?.methods ?? []);

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">
        Mining follows Motherlode: ore locations, signature lookup, typed rock-scan help, laser advice, and local refinery timers. No Motherlode account is required. Lodestar does not scrape another player&apos;s screen.
      </p>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ore name" />
      <Input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="Scanner signature" />
      <div className="grid gap-2 @xl:grid-cols-3">
        <Input value={mass} onChange={(event) => setMass(event.target.value)} placeholder="Mass" />
        <Input value={resistance} onChange={(event) => setResistance(event.target.value)} placeholder="Resistance" />
        <Input value={instability} onChange={(event) => setInstability(event.target.value)} placeholder="Instability" />
      </div>
      {typeof (payload?.scan as { massNote?: string } | undefined)?.massNote === "string" ? (
        <p className="text-xs text-cyan-50/65">{(payload?.scan as { massNote: string }).massNote}</p>
      ) : null}
      {hits.length > 0 ? (
        <p className="text-xs text-cyan-50/75">
          Signature {signature}: {hits.map((hit) => `${hit.ore} ×${hit.rocks} (${hit.kind})`).join(", ")}
        </p>
      ) : (
        <p className="text-xs text-cyan-50/55">Type the number from your own scan.</p>
      )}
      {advice ? (
        <p className="text-xs text-cyan-50/75">
          Loadout: {advice.laser}, {advice.modules.join(", ")}, {advice.gadget}. {advice.note}
        </p>
      ) : null}
      <ul className="space-y-2">
        {ores.slice(0, 8).map((entry) => (
          <li key={entry.name} className="rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
            {entry.name}
            {entry.signature ? ` · signature ${entry.signature}` : ""}
            <span className="block text-xs text-cyan-50/60">
              {entry.locations
                .slice(0, 6)
                .map((location) => `${location.name} (${location.system}${location.spawnPercent != null ? `, ${location.spawnPercent}%` : ""})`)
                .join(" · ") || "No spawn list in the local snapshot"}
            </span>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-cyan-200/20 p-3 space-y-2">
        <p className="text-sm font-medium">Refinery work order</p>
        <div className="grid gap-2 @xl:grid-cols-2">
          <Input value={ore} onChange={(event) => setOre(event.target.value)} placeholder="Ore" />
          <Input value={scu} onChange={(event) => setScu(event.target.value)} placeholder="SCU" />
          <Input value={station} onChange={(event) => setStation(event.target.value)} placeholder="Station" />
          <Input value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder="Minutes" />
        </div>
        <select className="w-full rounded-md border border-cyan-200/20 bg-transparent px-2 py-1 text-sm" value={method} onChange={(event) => setMethod(event.target.value)}>
          {methods.map((entry) => (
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
    </section>
  );
}

export function StockPanel() {
  const [state, update] = useCompanion();
  const [name, setName] = useState("Gold");
  const [quantity, setQuantity] = useState("8");
  const [location, setLocation] = useState("Area18");
  const [amount, setAmount] = useState("10000");
  const [note, setNote] = useState("Trade sale");
  const groups = stockByLocation(state.stock);
  const balance = ledgerBalance(state.ledger);

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">Inventory stays on this computer, grouped by location. Mark cargo in transit while it is on the ship. The ledger is aUEC in and out.</p>
      <div className="grid gap-2 @xl:grid-cols-3">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Item" />
        <Input value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="Quantity" />
        <Input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Location" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() =>
            update({
              ...state,
              stock: [
                ...state.stock,
                { id: crypto.randomUUID(), name, quantity: Number(quantity) || 0, unit: "SCU", location, quality: null, inTransit: false },
              ],
            })
          }
        >
          Store
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            update({
              ...state,
              stock: [
                ...state.stock,
                { id: crypto.randomUUID(), name, quantity: Number(quantity) || 0, unit: "SCU", location, quality: null, inTransit: true },
              ],
            })
          }
        >
          In transit
        </Button>
      </div>
      {groups.map((group) => (
        <div key={group.location}>
          <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">{group.location}</p>
          <ul className="text-sm">
            {group.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                <span className="flex-1">
                  {item.name} · {item.quantity} {item.unit}
                  {item.inTransit ? " · in transit" : ""}
                </span>
                <button
                  className="text-xs underline"
                  onClick={() => update({ ...state, stock: state.stock.filter((entry) => entry.id !== item.id) })}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="rounded-xl border border-cyan-200/20 p-3 space-y-2">
        <p className="text-sm font-medium">aUEC ledger · balance {balance.toLocaleString()}</p>
        <div className="grid gap-2 @xl:grid-cols-2">
          <Input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Amount" />
          <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note" />
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() =>
              update({
                ...state,
                ledger: [{ id: crypto.randomUUID(), at: new Date().toISOString(), amount: Number(amount) || 0, kind: "income", note }, ...state.ledger],
              })
            }
          >
            Income
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              update({
                ...state,
                ledger: [{ id: crypto.randomUUID(), at: new Date().toISOString(), amount: Number(amount) || 0, kind: "spend", note }, ...state.ledger],
              })
            }
          >
            Spend
          </Button>
        </div>
        <ul className="text-xs text-cyan-50/70">
          {state.ledger.slice(0, 8).map((entry) => (
            <li key={entry.id}>
              {entry.kind} {entry.amount.toLocaleString()} · {entry.note}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function TradePlanPanel() {
  const [commodity, setCommodity] = useState("Gold");
  const [ship, setShip] = useState("Drake Cutlass Black");
  const [budget, setBudget] = useState("200000");
  const [held, setHeld] = useState("46");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [box, setBox] = useState("8");
  const [boxes, setBoxes] = useState("5");
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function plan() {
    setError(null);
    const params = new URLSearchParams({ commodity, ship, budget, held, from, to, box, boxes, stops: "3" });
    const response = await fetch(`/api/trade/plan?${params.toString()}`);
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? "Trade plan failed");
      setPayload(null);
      return;
    }
    setPayload(body);
  }

  const buyers = (payload?.buyers as { sell: { terminal: string; place: string; price: number }; revenue: number; scu: number }[]) ?? [];
  const routes = (payload?.enRoute as { buy: { terminal: string }; sell: { terminal: string }; hold: { profit: number; loadedScu: number } }[]) ?? [];
  const budgeted = (payload?.routes as { buy: { terminal: string }; sell: { terminal: string }; hold: { profit: number; loadedScu: number; investment: number } }[]) ?? [];
  const grid = payload?.grid as { reason: string; fits: boolean } | undefined;

  return (
    <section className="mt-4 space-y-3 border-t border-cyan-200/10 pt-4">
      <p className="text-sm font-medium">Trade plan beyond one route</p>
      <p className="text-xs leading-5 text-cyan-50/65">The UEX route board above stays. This plan adds a budget, the best buyer for cargo you already hold, an origin-to-destination trip, and cargo-grid fit.</p>
      <div className="grid gap-2 @xl:grid-cols-2">
        <Input aria-label="Commodity" value={commodity} onChange={(event) => setCommodity(event.target.value)} placeholder="Commodity" />
        <Input aria-label="Ship" value={ship} onChange={(event) => setShip(event.target.value)} placeholder="Ship" />
        <Input aria-label="Budget aUEC" value={budget} onChange={(event) => setBudget(event.target.value)} placeholder="Budget aUEC" />
        <Input aria-label="SCU already held" value={held} onChange={(event) => setHeld(event.target.value)} placeholder="SCU already held" />
        <Input aria-label="Origin" value={from} onChange={(event) => setFrom(event.target.value)} placeholder="Origin" />
        <Input aria-label="Destination" value={to} onChange={(event) => setTo(event.target.value)} placeholder="Destination" />
        <Input aria-label="Box size SCU" value={box} onChange={(event) => setBox(event.target.value)} placeholder="Box size SCU" />
        <Input aria-label="Box count" value={boxes} onChange={(event) => setBoxes(event.target.value)} placeholder="Box count" />
      </div>
      <Button size="sm" onClick={() => void plan()}>
        Plan trade
      </Button>
      {error ? <p className="text-xs text-amber-100">{error}</p> : null}
      {grid ? <p className="text-xs text-cyan-50/75">{grid.reason}</p> : null}
      {budgeted.length > 0 ? (
        <ul className="text-xs">
          {budgeted.slice(0, 3).map((route) => (
            <li key={`budget-${route.buy.terminal}-${route.sell.terminal}`}>
              Budget route {route.buy.terminal} → {route.sell.terminal}: {route.hold.loadedScu} SCU, profit {route.hold.profit.toLocaleString()} aUEC after {route.hold.investment.toLocaleString()} aUEC
            </li>
          ))}
        </ul>
      ) : null}
      {buyers.length > 0 ? (
        <ul className="text-xs">
          {buyers.map((buyer) => (
            <li key={buyer.sell.terminal}>
              Best buyer {buyer.sell.terminal} at {buyer.sell.place}: {buyer.revenue.toLocaleString()} aUEC for {buyer.scu} SCU
            </li>
          ))}
        </ul>
      ) : null}
      {routes.length > 0 ? (
        <ul className="text-xs">
          {routes.map((route) => (
            <li key={`${route.buy.terminal}-${route.sell.terminal}`}>
              En route {route.buy.terminal} → {route.sell.terminal} · {route.hold.loadedScu} SCU · profit {route.hold.profit.toLocaleString()} aUEC
            </li>
          ))}
        </ul>
      ) : payload ? (
        <p className="text-xs text-cyan-50/55">No en-route trip matches that origin and destination. Leave them blank to use the budget routes.</p>
      ) : null}
    </section>
  );
}

export function HaulPanel() {
  const [query, setQuery] = useState("");
  const [missions, setMissions] = useState<{ uuid: string; title: string; pickup: string; dropoff: string; pay: number | null; minutes: number | null }[]>([]);
  const [state, update] = useCompanion();
  const [cargo, setCargo] = useState("46");
  const [scu, setScu] = useState("8");
  const ordered = useMemo(() => loadOrder(state.hauls, Number(cargo) || 0), [state.hauls, cargo]);

  useEffect(() => {
    void fetch(`/api/hauling?q=${encodeURIComponent(query)}`)
      .then((response) => response.json())
      .then((payload) => setMissions(payload.missions ?? []));
  }, [query]);

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">Accept a haul, list the drop-offs, and load against the ship hold. Pay and duration come from the wiki snapshot when the 5.0 extract left them blank.</p>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search hauling contracts" />
      <div className="grid gap-2 @xl:grid-cols-2">
        <Input aria-label="Hold SCU" value={cargo} onChange={(event) => setCargo(event.target.value)} placeholder="Hold SCU" />
        <Input aria-label="This haul SCU" value={scu} onChange={(event) => setScu(event.target.value)} placeholder="This haul SCU" />
      </div>
      <ul className="space-y-2">
        {missions.slice(0, 8).map((mission) => (
          <li key={mission.uuid} className="flex items-center justify-between gap-2 rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
            <span>
              {mission.title}
              <span className="block text-xs text-cyan-50/55">
                {mission.pickup} → {mission.dropoff}
                {mission.pay ? ` · ${mission.pay.toLocaleString()} aUEC` : ""}
                {mission.minutes ? ` · ${Math.round(mission.minutes)} min` : ""}
              </span>
            </span>
            <Button
              size="xs"
              onClick={() =>
                update({
                  ...state,
                  hauls: [
                    ...state.hauls,
                    {
                      id: crypto.randomUUID(),
                      title: mission.title,
                      pickup: mission.pickup,
                      dropoff: mission.dropoff,
                      scu: Number(scu) || 0,
                      pay: mission.pay,
                      loaded: false,
                      delivered: false,
                    },
                  ],
                })
              }
            >
              Accept
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-xs uppercase tracking-[0.14em] text-cyan-100/60">Load order</p>
      <ul className="text-sm">
        {ordered.map((entry) => (
          <li key={entry.haul.id} className="flex items-center gap-2">
            <span className="flex-1">
              {entry.haul.dropoff}: {entry.haul.title} · {entry.haul.scu} SCU · {entry.fits ? "fits" : "does not fit"}
            </span>
            <button
              className="text-xs underline"
              onClick={() => update({ ...state, hauls: state.hauls.filter((haul) => haul.id !== entry.haul.id) })}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RankPanel() {
  const [ladders, setLadders] = useState<
    { faction: string; ranks: { rank: string; contracts: { title: string; pay: number | null; minutes: number | null }[] }[] }[]
  >([]);
  const [query, setQuery] = useState("");
  const [openFaction, setOpenFaction] = useState<string | null>(null);
  useEffect(() => {
    void fetch("/api/reputation")
      .then((response) => response.json())
      .then((payload) => setLadders(payload.ladders ?? []));
  }, []);
  const needle = query.trim().toLowerCase();
  const shown = ladders.filter((ladder) => !needle || ladder.faction.toLowerCase().includes(needle));
  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">
        Reputation by faction. Open a faction, then open a rank to see its contracts. Contract lookup still shows the rank a contract requires.
      </p>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Faction" aria-label="Faction" />
      {shown.map((ladder) => {
        const open = openFaction === ladder.faction;
        return (
          <div key={ladder.faction} className="rounded-lg border border-cyan-200/15">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
              onClick={() => setOpenFaction(open ? null : ladder.faction)}
            >
              <span className="text-sm font-medium">{ladder.faction}</span>
              <span className="text-xs text-cyan-50/55">{ladder.ranks.length} ranks</span>
            </button>
            {open
              ? ladder.ranks.map((rank) => (
                  <details key={rank.rank} className="border-t border-cyan-200/10 px-3 py-2">
                    <summary className="cursor-pointer text-sm">
                      {rank.rank}
                      <span className="ml-2 text-xs text-cyan-50/55">{rank.contracts.length} contracts</span>
                    </summary>
                    <ul className="mt-2 space-y-2">
                      {rank.contracts.map((contract, index) => (
                        <li key={`${contract.title}-${index}`} className="text-sm leading-5">
                          <span className="block break-words">{displayTitle(contract.title)}</span>
                          <span className="block text-xs text-cyan-50/55">
                            {[contract.pay ? `${contract.pay.toLocaleString()} aUEC` : null, contract.minutes ? `${contract.minutes} min` : null]
                              .filter(Boolean)
                              .join(" · ") || "Pay not listed"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))
              : null}
          </div>
        );
      })}
    </section>
  );
}

export function NavPanel() {
  const [line, setLine] = useState("Coordinates: x:12905757636 y:40955550 z:295167");
  const [lat, setLat] = useState("0");
  const [lon, setLon] = useState("0");
  const [height, setHeight] = useState("0");
  const parsed = parseShowLocation(line);
  const body = parsed ? locateOnBody(parsed) : null;
  const nav =
    body != null
      ? surfaceNav(body, { latitude: Number(lat) || 0, longitude: Number(lon) || 0, heightM: Number(height) || 0 })
      : null;

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">
        Paste the Star Citizen `/showlocation` clipboard line. Lodestar works out the nearest body, then heading, distance, and arrival height to the destination you enter.
      </p>
      <div className="flex gap-2">
        <Input value={line} onChange={(event) => setLine(event.target.value)} placeholder="Coordinates: x:… y:… z:…" />
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.readText().then((text) => {
              if (text.trim()) setLine(text.trim());
            });
          }}
        >
          Paste
        </Button>
      </div>
      <div className="grid gap-2 @xl:grid-cols-3">
        <Input value={lat} onChange={(event) => setLat(event.target.value)} placeholder="Target latitude" />
        <Input value={lon} onChange={(event) => setLon(event.target.value)} placeholder="Target longitude" />
        <Input value={height} onChange={(event) => setHeight(event.target.value)} placeholder="Target height m" />
      </div>
      {body ? (
        <p className="text-sm">
          {body.name} · {body.system} · lat {body.latitude.toFixed(3)} · lon {body.longitude.toFixed(3)} · height {Math.round(body.heightM)} m
        </p>
      ) : (
        <p className="text-xs text-cyan-50/55">Paste a /showlocation line to place yourself.</p>
      )}
      {nav ? (
        <p className="text-sm">
          Heading {nav.heading.toFixed(0)}° · {(nav.distanceM / 1000).toFixed(2)} km · arrival height {nav.arrivalHeightM >= 0 ? `${Math.round(nav.arrivalHeightM)} m above` : `${Math.round(-nav.arrivalHeightM)} m below`}
        </p>
      ) : null}
    </section>
  );
}

export function VersePanel() {
  const [query, setQuery] = useState("");
  const [trades, setTrades] = useState<WikeloTrade[]>([]);
  const [zones, setZones] = useState<{ name: string; boards: string; route: string[] }[]>([]);
  const [salvage, setSalvage] = useState<{ name: string; how: string; note: string }[]>([]);
  const [state, update] = useCompanion();

  useEffect(() => {
    void fetch(`/api/verse?q=${encodeURIComponent(query)}`)
      .then((response) => response.json())
      .then((payload) => {
        setTrades(payload.wikelo ?? []);
        setZones(payload.contested?.zones ?? []);
        setSalvage(payload.salvage ?? []);
      });
  }, [query]);

  return (
    <section className="space-y-3">
      <p className="text-sm leading-6 text-cyan-50/70">Wikelo trades measured against what you have, salvage reference, and contested-zone routes for the executive hangar boards.</p>
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Wikelo rewards" />
      {trades.slice(0, 8).map((trade) => {
        const missing = wikeloMissing(trade, state.wikeloHave);
        return (
          <div key={trade.contract} className="rounded-lg border border-cyan-200/15 px-3 py-2">
            <p className="text-sm">{trade.reward}</p>
            <p className="text-xs text-cyan-50/55">{trade.contract}</p>
            <ul className="mt-1 text-xs">
              {missing.map((item) => (
                <li key={item.name} className="flex items-center gap-2">
                  <span className="flex-1">
                    {item.quantity}× {item.name} · missing {item.missing}
                  </span>
                  <Input
                    className="h-7 w-16"
                    aria-label={`${item.name} on hand`}
                    value={state.wikeloHave[item.name] ?? ""}
                    onChange={(event) =>
                      update({
                        ...state,
                        wikeloHave: { ...state.wikeloHave, [item.name]: Number(event.target.value) || 0 },
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <div>
        <p className="text-sm font-medium">Salvage</p>
        <ul className="text-xs text-cyan-50/70">
          {salvage.map((item) => (
            <li key={item.name}>
              {item.name}: {item.how}. {item.note}
            </li>
          ))}
        </ul>
      </div>
      {zones.map((zone) => (
        <div key={zone.name} className="rounded-lg border border-cyan-200/15 px-3 py-2">
          <p className="text-sm font-medium">
            {zone.name} · {zone.boards}
          </p>
          <ol className="mt-1 list-decimal pl-4 text-xs text-cyan-50/70">
            {zone.route.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  );
}
