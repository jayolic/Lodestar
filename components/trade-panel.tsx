"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

type CargoShip = {
  name: string;
  cargoScu: number;
  manufacturer: string | null;
  role: string | null;
};

type RouteQuote = {
  terminalId: number;
  terminal: string;
  place: string;
  system: string | null;
  price: number;
  stock: number;
};

type HoldProfit = {
  cargoScu: number;
  loadedScu: number;
  limitedBy: string;
  investment: number;
  revenue: number;
  profit: number;
  profitPerScu: number;
};

type RankedRoute = {
  buy: RouteQuote;
  sell: RouteQuote;
  distanceGm: number | null;
  hold: HoldProfit;
};

type TradeBoard = {
  ship: CargoShip;
  commodity: { name: string; illegal: boolean };
  reportedVersion: string | null;
  buys: RouteQuote[];
  sells: RouteQuote[];
  routes: RankedRoute[];
  best: RankedRoute | null;
  selected: RankedRoute | null;
};

const DEFAULT_SHIP = "Drake Cutlass Black";

export function TradePanel() {
  const [ships, setShips] = useState<CargoShip[]>([]);
  const [shipName, setShipName] = useState(DEFAULT_SHIP);
  const [commodity, setCommodity] = useState("Gold");
  const [buyId, setBuyId] = useState<number | null>(null);
  const [sellId, setSellId] = useState<number | null>(null);
  const [board, setBoard] = useState<TradeBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [shipsError, setShipsError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/ships")
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Ship list unavailable");
        setShips(payload.ships ?? []);
      })
      .catch((reason: unknown) => {
        setShipsError(reason instanceof Error ? reason.message : "Ship list unavailable");
      });
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void loadBoard(commodity, shipName, buyId, sellId, {
        setBoard,
        setError,
        setLoading,
      });
    }, 200);
    return () => window.clearTimeout(handle);
  }, [commodity, shipName, buyId, sellId]);

  const selectedShip = ships.find((ship) => ship.name === shipName) ?? board?.ship ?? null;

  return (
    <section className="mt-4 space-y-3">
      <div>
        <h2 className="text-sm font-medium">Trade routes</h2>
        <p className="mt-1 text-xs leading-5 text-cyan-50/60">
          Buy and sell prices, stock, and distances come from UEX player reports. Cargo holds are the
          SCU values in the 5.0 game files. Check the terminal in game before you commit a load.
        </p>
      </div>

      <label className="block text-xs text-cyan-50/70">
        Commodity
        <Input
          value={commodity}
          onChange={(event) => {
            setCommodity(event.target.value);
            setBuyId(null);
            setSellId(null);
          }}
          placeholder="Gold, Quantainium, Laranite"
          className="mt-1 border-cyan-200/20 bg-white/5"
          aria-label="Trade commodity"
        />
      </label>

      <div>
        <label className="block text-xs text-cyan-50/70">
          Ship
          <select
            value={shipName}
            onChange={(event) => setShipName(event.target.value)}
            className="mt-1 h-8 w-full rounded-lg border border-cyan-200/20 bg-white/5 px-2 text-sm text-cyan-50"
            aria-label="Cargo ship"
          >
            {ships.map((ship) => (
              <option key={ship.name} value={ship.name}>
                {ship.name} · {formatScu(ship.cargoScu)}
              </option>
            ))}
          </select>
        </label>
        {shipsError ? <p className="mt-2 text-xs text-amber-100">{shipsError}</p> : null}
        {selectedShip ? (
          <p className="mt-2 text-xs text-cyan-50/70">
            {selectedShip.name} holds {formatScu(selectedShip.cargoScu)} from the 5.0 game files
            {selectedShip.role ? ` · ${selectedShip.role}` : ""}
          </p>
        ) : null}
      </div>

      {loading ? <p className="text-xs text-cyan-50/60">Reading UEX prices and distances…</p> : null}
      {error ? <p className="text-xs text-amber-100">{error}</p> : null}
      {!loading && !error && commodity.trim() && !board ? (
        <p className="text-xs text-cyan-50/60">No UEX commodity matches that name.</p>
      ) : null}

      {board ? (
        <div className="space-y-3">
          <p className="text-xs text-cyan-50/70">
            {board.commodity.name}
            {board.commodity.illegal ? " · Illegal" : ""}
            {board.reportedVersion ? ` · UEX data marked ${board.reportedVersion}` : ""}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <QuoteColumn
              title="Buy across locations"
              empty="No buy prices reported."
              quotes={board.buys}
              selectedId={buyId}
              onPick={setBuyId}
            />
            <QuoteColumn
              title="Sell across locations"
              empty="No sell prices reported."
              quotes={board.sells}
              selectedId={sellId}
              onPick={setSellId}
            />
          </div>

          {board.selected ? (
            <RouteCard
              title="Your route"
              route={board.selected}
              highlight={board.best != null && sameRoute(board.selected, board.best)}
            />
          ) : (
            <p className="text-xs text-cyan-50/55">Pick a buy location and a sell location to price that route.</p>
          )}

          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">
              Routes by profit for this hold
            </p>
            {board.routes.length === 0 ? (
              <p className="mt-1 text-xs text-cyan-50/55">No profitable route is reported for this commodity.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {board.routes.map((route, index) => (
                  <li key={`${route.buy.terminalId}-${route.sell.terminalId}`}>
                    <button
                      className="w-full text-left"
                      onClick={() => {
                        setBuyId(route.buy.terminalId);
                        setSellId(route.sell.terminalId);
                      }}
                    >
                      <RouteCard
                        title={index === 0 ? "Highest profit" : `Route ${index + 1}`}
                        route={route}
                        highlight={index === 0}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function QuoteColumn({
  title,
  quotes,
  selectedId,
  empty,
  onPick,
}: {
  title: string;
  quotes: RouteQuote[];
  selectedId: number | null;
  empty: string;
  onPick: (id: number) => void;
}) {
  return (
    <div>
      <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">{title}</p>
      {quotes.length === 0 ? (
        <p className="mt-1 text-xs text-cyan-50/55">{empty}</p>
      ) : (
        <ul className="mt-1 max-h-56 space-y-1 overflow-auto">
          {quotes.map((quote) => (
            <li key={quote.terminalId}>
              <button
                className={`block w-full rounded-md border px-2 py-1.5 text-left text-xs ${
                  selectedId === quote.terminalId
                    ? "border-cyan-200/50 bg-cyan-200/10"
                    : "border-cyan-200/10 bg-white/[0.02]"
                }`}
                onClick={() => onPick(quote.terminalId)}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span>{quote.place}</span>
                  <span className="shrink-0 font-mono text-cyan-100">{formatAuec(quote.price)}</span>
                </span>
                <span className="mt-0.5 block text-cyan-50/50">
                  {[quote.system, quote.terminal].filter(Boolean).join(" · ")}
                  {quote.stock > 0 ? ` · ${formatScu(quote.stock)}` : " · stock not reported"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RouteCard({ title, route, highlight }: { title: string; route: RankedRoute; highlight: boolean }) {
  return (
    <div
      className={`rounded-lg border p-2.5 ${
        highlight ? "border-amber-200/40 bg-amber-200/10" : "border-cyan-200/15 bg-white/[0.03]"
      }`}
    >
      <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/70 uppercase">{title}</p>
      <p className="mt-1 text-xs text-cyan-50">
        {route.buy.place} → {route.sell.place}
      </p>
      <p className="text-[11px] text-cyan-50/55">
        {route.buy.terminal} → {route.sell.terminal}
      </p>
      <p className="mt-1 text-xs text-cyan-50/75">
        Buy {formatAuec(route.buy.price)} · Sell {formatAuec(route.sell.price)} ·{" "}
        {route.distanceGm == null ? "Distance not reported" : `${formatDistance(route.distanceGm)}`}
      </p>
      <p className="mt-1 text-sm font-medium text-cyan-50">
        {formatAuec(route.hold.profit)} profit on {formatScu(route.hold.loadedScu)}
      </p>
      <p className="text-[11px] text-cyan-50/60">
        Ship hold {formatScu(route.hold.cargoScu)} · {route.hold.profitPerScu.toLocaleString("en-US")} aUEC per SCU ·
        load limited by {route.hold.limitedBy} · cost {formatAuec(route.hold.investment)}
      </p>
    </div>
  );
}

function sameRoute(left: RankedRoute, right: RankedRoute): boolean {
  return left.buy.terminalId === right.buy.terminalId && left.sell.terminalId === right.sell.terminalId;
}

function formatAuec(value: number): string {
  return `${Math.round(value).toLocaleString("en-US")} aUEC`;
}

function formatScu(value: number): string {
  return `${value.toLocaleString("en-US")} SCU`;
}

function formatDistance(value: number): string {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })} GM`;
}

async function loadBoard(
  commodity: string,
  ship: string,
  buyId: number | null,
  sellId: number | null,
  setters: {
    setBoard: (board: TradeBoard | null) => void;
    setError: (error: string | null) => void;
    setLoading: (loading: boolean) => void;
  },
) {
  const trimmed = commodity.trim();
  if (!trimmed || !ship) {
    setters.setBoard(null);
    setters.setError(null);
    return;
  }
  setters.setLoading(true);
  setters.setError(null);
  try {
    const params = new URLSearchParams({ commodity: trimmed, ship });
    if (buyId != null) params.set("buy", String(buyId));
    if (sellId != null) params.set("sell", String(sellId));
    const response = await fetch(`/api/trade/routes?${params}`);
    const payload = await response.json();
    if (response.status === 404) {
      setters.setBoard(null);
      return;
    }
    if (!response.ok) throw new Error(payload.error ?? "UEX routes unavailable");
    setters.setBoard(payload);
  } catch (reason) {
    setters.setBoard(null);
    setters.setError(reason instanceof Error ? reason.message : "UEX routes unavailable");
  } finally {
    setters.setLoading(false);
  }
}
