"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/components/locale-provider";
import { planetForBody } from "@/lib/starmap-layout";
import { resolveTradeBody } from "@/lib/trade-map";
import type { SystemMap } from "@/lib/types";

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
  planet?: string | null;
  orbit?: string | null;
  moon?: string | null;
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

export type RankedRoute = {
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

export function TradePanel({ onRouteChange }: { onRouteChange?: (route: RankedRoute | null) => void }) {
  const { t } = useLocale();
  const [ships, setShips] = useState<CargoShip[]>([]);
  const [shipName, setShipName] = useState(DEFAULT_SHIP);
  const [shipQuery, setShipQuery] = useState("");
  const [shipFilter, setShipFilter] = useState(false);
  const [shipOpen, setShipOpen] = useState(false);
  const [commodity, setCommodity] = useState("Gold");
  const [buyId, setBuyId] = useState<number | null>(null);
  const [sellId, setSellId] = useState<number | null>(null);
  const [buyQuery, setBuyQuery] = useState("");
  const [sellQuery, setSellQuery] = useState("");
  const [board, setBoard] = useState<TradeBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [shipsError, setShipsError] = useState<string | null>(null);
  const [maps, setMaps] = useState<SystemMap[]>([]);

  useEffect(() => {
    void Promise.all(
      (["stanton", "pyro", "nyx"] as const).map(async (system) => {
        const response = await fetch(`/api/map?system=${system}`);
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Map unavailable");
        return payload as SystemMap;
      }),
    )
      .then(setMaps)
      .catch(() => setMaps([]));
  }, []);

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

  useEffect(() => {
    onRouteChange?.(board?.selected ?? null);
  }, [board?.selected, onRouteChange]);

  useEffect(() => {
    function close(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const root = document.getElementById("lodestar-ship-picker");
      if (root && !root.contains(target)) setShipOpen(false);
    }
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);

  const selectedShip = ships.find((ship) => ship.name === shipName) ?? board?.ship ?? null;
  const shipNeedle = shipQuery.trim().toLowerCase();
  const matchingShips =
    shipFilter && shipNeedle
      ? ships.filter((ship) => ship.name.toLowerCase().includes(shipNeedle))
      : ships;
  const listedShips = shipOpen ? matchingShips : [];
  const buyQuotes = useMemo(() => filterQuotes(board?.buys ?? [], buyQuery, maps), [board?.buys, buyQuery, maps]);
  const sellQuotes = useMemo(() => filterQuotes(board?.sells ?? [], sellQuery, maps), [board?.sells, sellQuery, maps]);

  return (
    <section className="mt-4 space-y-3">
      <div>
        <h2 className="text-sm font-medium">{t("tradeRoutes")}</h2>
        <p className="mt-1 text-xs leading-5 text-cyan-50/60">
          {t("tradeHelp")}
        </p>
      </div>

      <label className="block text-xs text-cyan-50/70">
        {t("commodity")}
        <Input
          value={commodity}
          onChange={(event) => {
            setCommodity(event.target.value);
            setBuyId(null);
            setSellId(null);
          }}
          placeholder="Gold, Quantainium, Laranite"
          className="mt-1 border-cyan-200/20 bg-white/5"
          aria-label={t("tradeCommodity")}
        />
      </label>

      <div id="lodestar-ship-picker" className="relative">
        <p className="text-xs text-cyan-50/70">{t("ship")}</p>
        <Input
          value={shipQuery}
          onChange={(event) => {
            setShipQuery(event.target.value);
            setShipFilter(true);
            setShipOpen(true);
          }}
          placeholder={t("findShip")}
          className="mt-1 border-cyan-200/20 bg-white/5"
          aria-label={t("findShip")}
        />
        <button
          type="button"
          className="mt-1 flex h-8 w-full items-center justify-between rounded-lg border border-cyan-200/20 bg-[#0d161d] px-2 text-left text-sm text-cyan-50"
          aria-label={t("cargoShip")}
          aria-expanded={shipOpen}
          aria-haspopup="listbox"
          onClick={() => {
            setShipOpen((open) => {
              const next = !open;
              if (next) setShipFilter(false);
              return next;
            });
          }}
        >
          <span>
            {selectedShip ? `${selectedShip.name} · ${formatScu(selectedShip.cargoScu)}` : shipName}
          </span>
          <span className="text-cyan-100/70">{shipOpen ? "▴" : "▾"}</span>
        </button>
        {listedShips.length > 0 ? (
          <ul
            role="listbox"
            aria-label={t("cargoShips")}
            className="mt-1 max-h-40 w-full overflow-auto rounded-lg border border-cyan-200/25 bg-[#0d161d] py-1 shadow-lg"
          >
            {listedShips.map((ship) => {
              const active = ship.name === shipName;
              return (
                <li key={ship.name}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`block w-full px-2 py-1.5 text-left text-sm ${
                      active ? "bg-cyan-200/15 text-cyan-50" : "text-cyan-50 hover:bg-cyan-200/10"
                    }`}
                    onClick={() => {
                      setShipName(ship.name);
                      setShipOpen(false);
                      setShipFilter(false);
                    }}
                  >
                    {ship.name} · {formatScu(ship.cargoScu)}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {shipNeedle && matchingShips.length === 0 ? (
          <p className="mt-2 text-xs text-cyan-50/60">{t("noShipMatch")}</p>
        ) : null}
        {shipsError ? <p className="mt-2 text-xs text-amber-100">{shipsError}</p> : null}
        {selectedShip ? (
          <p className="mt-2 text-xs text-cyan-50/70">
            {t("shipHolds", { ship: selectedShip.name, scu: formatScu(selectedShip.cargoScu) })}
            {selectedShip.role ? ` · ${selectedShip.role}` : ""}
          </p>
        ) : null}
      </div>

      {loading ? <p className="text-xs text-cyan-50/60">{t("readingUex")}</p> : null}
      {error ? <p className="text-xs text-amber-100">{error}</p> : null}
      {!loading && !error && commodity.trim() && !board ? (
        <p className="text-xs text-cyan-50/60">{t("noCommodity")}</p>
      ) : null}

      {board ? (
        <div className="space-y-3">
          <p className="text-xs text-cyan-50/70">
            {board.commodity.name}
            {board.commodity.illegal ? ` · ${t("illegal")}` : ""}
            {board.reportedVersion ? ` · ${t("uexMarked", { version: board.reportedVersion })}` : ""}
          </p>

          <div className="grid gap-3 @2xl:grid-cols-2">
            <QuoteColumn
              title={t("buyAcross")}
              empty={t("noBuyPrices")}
              searchLabel={t("findBuy")}
              query={buyQuery}
              onQuery={setBuyQuery}
              quotes={buyQuotes}
              selectedId={buyId}
              onPick={setBuyId}
            />
            <QuoteColumn
              title={t("sellAcross")}
              empty={t("noSellPrices")}
              searchLabel={t("findSell")}
              query={sellQuery}
              onQuery={setSellQuery}
              quotes={sellQuotes}
              selectedId={sellId}
              onPick={setSellId}
            />
          </div>

          {board.selected ? (
            <RouteCard
              title={t("yourRoute")}
              route={board.selected}
              highlight={board.best != null && sameRoute(board.selected, board.best)}
            />
          ) : (
            <p className="text-xs text-cyan-50/55">{t("pickRoute")}</p>
          )}

          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">
              {t("routesByProfit")}
            </p>
            {board.routes.length === 0 ? (
              <p className="mt-1 text-xs text-cyan-50/55">{t("noProfitRoute")}</p>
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
                        title={index === 0 ? t("highestProfit") : t("routeN", { n: index + 1 })}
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
  searchLabel,
  query,
  onQuery,
  onPick,
}: {
  title: string;
  quotes: RouteQuote[];
  selectedId: number | null;
  empty: string;
  searchLabel: string;
  query: string;
  onQuery: (value: string) => void;
  onPick: (id: number) => void;
}) {
  const { t } = useLocale();
  return (
    <div>
      <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">{title}</p>
      <Input
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder={searchLabel}
        className="mt-1 border-cyan-200/20 bg-white/5"
        aria-label={searchLabel}
      />
      {quotes.length === 0 ? (
        <p className="mt-1 text-xs text-cyan-50/55">{query.trim() ? t("noLocationMatch") : empty}</p>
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
                  {quote.stock > 0 ? ` · ${formatScu(quote.stock)}` : ` · ${t("stockMissing")}`}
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
  const { t } = useLocale();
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
        {t("buyPrice", { price: formatAuec(route.buy.price) })} · {t("sellPrice", { price: formatAuec(route.sell.price) })} ·{" "}
        {route.distanceGm == null ? t("distanceMissing") : `${formatDistance(route.distanceGm)}`}
      </p>
      <p className="mt-1 text-sm font-medium text-cyan-50">
        {t("profitOn", { profit: formatAuec(route.hold.profit), scu: formatScu(route.hold.loadedScu) })}
      </p>
      <p className="text-[11px] text-cyan-50/60">
        {t("holdLine", {
          hold: formatScu(route.hold.cargoScu),
          per: route.hold.profitPerScu.toLocaleString("en-US"),
          limit: route.hold.limitedBy,
          cost: formatAuec(route.hold.investment),
        })}
      </p>
    </div>
  );
}

function filterQuotes(quotes: RouteQuote[], query: string, maps: SystemMap[]): RouteQuote[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return quotes;
  const bodies = maps.flatMap((map) => map.bodies);
  const places = maps.flatMap((map) => map.places);
  return quotes.filter((quote) => {
    const body = resolveTradeBody(quote.place, bodies, places) ?? resolveTradeBody(quote.terminal, bodies, places);
    const planet = body ? planetForBody(bodies, body.uuid) : null;
    return [quote.place, quote.terminal, quote.system, body?.name, planet?.name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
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
