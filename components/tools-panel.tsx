"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ExternalLink, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LinkedAnchor } from "@/components/linked-tool";
import { useLocale } from "@/components/locale-provider";
import { blockedEmbedSites } from "@/lib/linked-tools";
import { COMMUNITY_TOOLS, type ToolCategory } from "@/lib/tools";
import type { MessageKey } from "@/lib/messages";

const FAVORITES_KEY = "lodestar.tools.v1";
const LEGACY_FAVORITES_KEY = "chartroom.tools.v1";
const CATEGORIES: ToolCategory[] = ["Ships", "Trade", "Shopping", "Missions", "Reference"];

function subscribeDesktop() {
  return () => {};
}

function desktopSnapshot() {
  return Boolean(window.lodestar?.desktop);
}

function serverDesktopSnapshot() {
  return false;
}

type TradeMatch = { id: number; name: string; code: string; illegal: boolean };
type TradeQuote = {
  terminal: string;
  place: string;
  system: string | null;
  priceBuy: number;
  priceSell: number;
  scuBuy: number;
  scuSell: number;
};
type TradeLookup = {
  commodity: TradeMatch;
  buys: TradeQuote[];
  sells: TradeQuote[];
  reportedVersion: string | null;
};

const CATEGORY_KEYS: Record<ToolCategory, MessageKey> = {
  Ships: "categoryShips",
  Trade: "categoryTrade",
  Shopping: "categoryShopping",
  Missions: "categoryMissions",
  Reference: "categoryReference",
};

const TOOL_TABS = [
  ["links", "Links"],
  ["prices", "Prices"],
] as const;

export function ToolsPanel() {
  const { t } = useLocale();
  const desktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, serverDesktopSnapshot);
  const [tab, setTab] = useState<(typeof TOOL_TABS)[number][0]>("links");
  const [filter, setFilter] = useState("");
  const favorites = useSyncExternalStore(subscribeFavorites, readFavorites, emptyFavorites);
  const [tradeQuery, setTradeQuery] = useState("Gold");
  const [matches, setMatches] = useState<TradeMatch[]>([]);
  const [lookup, setLookup] = useState<TradeLookup | null>(null);
  const [tradeError, setTradeError] = useState<string | null>(null);
  const [tradeLoading, setTradeLoading] = useState(false);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void runTrade(tradeQuery, {
        setMatches,
        setLookup,
        setTradeError,
        setTradeLoading,
      });
    }, 250);
    return () => window.clearTimeout(handle);
  }, [tradeQuery]);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const tools = needle
      ? COMMUNITY_TOOLS.filter(
          (tool) =>
            tool.name.toLowerCase().includes(needle) ||
            tool.summary.toLowerCase().includes(needle) ||
            tool.category.toLowerCase().includes(needle),
        )
      : COMMUNITY_TOOLS;
    return [...tools].sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)));
  }, [filter, favorites]);

  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("lodestar-favorites"));
  }

  return (
    <section className="mt-4 space-y-4">
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Tools sections">
        {TOOL_TABS.map(([id, label]) => (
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
      {tab === "links" ? (
      <>
      <div>
        <h2 className="text-sm font-medium">{t("communityTools")}</h2>
        <p className="mt-1 text-xs leading-5 text-cyan-50/60">
          {t("toolsHelp")}
        </p>
        {desktop ? null : (
          <p className="mt-1 text-xs leading-5 text-cyan-50/55">
            In a browser page, a site that blocks embedding shows an in-app note instead. Known embed blocks: {blockedEmbedSites().map((site) => site.name).join(", ")}.
          </p>
        )}
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t("filterTools")}
          className="mt-2 border-cyan-200/20 bg-white/5"
          aria-label={t("filterToolsAria")}
        />
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-cyan-200/20 p-3 text-sm text-cyan-50/60">
          {t("noTool")}
        </p>
      ) : (
        CATEGORIES.map((category) => {
          const tools = visible.filter((tool) => tool.category === category);
          if (tools.length === 0) return null;
          return (
            <div key={category}>
              <p className="mb-1 font-mono text-[10px] tracking-[0.16em] text-cyan-200/60 uppercase">{t(CATEGORY_KEYS[category])}</p>
              <ul className="space-y-2">
                {tools.map((tool) => {
                  const pinned = favorites.includes(tool.id);
                  return (
                    <li key={tool.id} className="flex items-start gap-2 rounded-lg border border-cyan-200/15 p-2.5">
                      <div className="min-w-0 flex-1">
                        <LinkedAnchor
                          href={tool.href}
                          name={tool.name}
                          className="inline-flex items-center gap-1 text-sm font-medium text-cyan-50 hover:underline"
                        >
                          {tool.name}
                          <ExternalLink className="size-3" />
                        </LinkedAnchor>
                        <p className="text-xs text-cyan-50/60">{tool.summary}</p>
                      </div>
                      <Button
                        size="icon-xs"
                        variant={pinned ? "default" : "ghost"}
                        aria-label={pinned ? t("unpinTool", { name: tool.name }) : t("pinTool", { name: tool.name })}
                        onClick={() => toggleFavorite(tool.id)}
                      >
                        <Star />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })
      )}
      </>
      ) : (
      <div className="rounded-xl border border-cyan-200/20 bg-white/[0.03] p-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-medium">{t("uexPrices")}</h3>
          <LinkedAnchor href="https://uexcorp.space/" name="UEX Corp" className="text-[11px] text-cyan-100/70 hover:underline">
            {t("openUex")}
          </LinkedAnchor>
        </div>
        <p className="mt-1 text-xs text-cyan-50/60">
          {t("uexHelp")}
        </p>
        <Input
          value={tradeQuery}
          onChange={(event) => setTradeQuery(event.target.value)}
          placeholder={t("commodityExample")}
          className="mt-2 border-cyan-200/20 bg-white/5"
          aria-label={t("commoditySearch")}
        />
        {tradeLoading ? <p className="mt-2 text-xs text-cyan-50/60">{t("readingUexPrices")}</p> : null}
        {tradeError ? <p className="mt-2 text-xs text-amber-100">{tradeError}</p> : null}
        {!tradeLoading && !tradeError && tradeQuery.trim() && !lookup ? (
          <p className="mt-2 text-xs text-cyan-50/60">{t("noCommodity")}</p>
        ) : null}
        {matches.length > 1 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {matches.map((match) => (
              <Button key={match.id} size="xs" variant="outline" onClick={() => setTradeQuery(match.name)}>
                {match.name}
              </Button>
            ))}
          </div>
        ) : null}
        {lookup ? (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-cyan-50/70">
              {lookup.commodity.name}
              {lookup.commodity.illegal ? ` · ${t("illegal")}` : ""}
              {lookup.reportedVersion ? ` · ${t("uexMarked", { version: lookup.reportedVersion })}` : ""}
            </p>
            <QuoteList title={t("bestSell")} quotes={lookup.sells} priceKey="priceSell" empty={t("noSellPrices")} />
            <QuoteList title={t("cheapestBuy")} quotes={lookup.buys} priceKey="priceBuy" empty={t("noBuyPrices")} />
          </div>
        ) : null}
      </div>
      )}
    </section>
  );
}

function QuoteList({
  title,
  quotes,
  priceKey,
  empty,
}: {
  title: string;
  quotes: TradeQuote[];
  priceKey: "priceBuy" | "priceSell";
  empty: string;
}) {
  return (
    <div>
      <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-100/60 uppercase">{title}</p>
      {quotes.length === 0 ? (
        <p className="mt-1 text-xs text-cyan-50/55">{empty}</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {quotes.map((quote) => (
            <li key={`${title}-${quote.terminal}`} className="flex items-start justify-between gap-2 text-xs">
              <span>
                {quote.place}
                <span className="block text-cyan-50/50">
                  {[quote.system, quote.terminal].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="font-mono text-cyan-100">{formatAuec(quote[priceKey])}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatAuec(value: number): string {
  return `${Math.round(value).toLocaleString("en-US")} aUEC`;
}

const EMPTY_FAVORITES: string[] = [];
let favoriteCacheRaw = "";
let favoriteCacheValue: string[] = EMPTY_FAVORITES;

function emptyFavorites(): string[] {
  return EMPTY_FAVORITES;
}

function readFavorites(): string[] {
  try {
    const raw =
      window.localStorage.getItem(FAVORITES_KEY) ??
      window.localStorage.getItem(LEGACY_FAVORITES_KEY) ??
      "[]";
    if (raw === favoriteCacheRaw) return favoriteCacheValue;
    const parsed = JSON.parse(raw) as unknown;
    favoriteCacheRaw = raw;
    favoriteCacheValue = Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : EMPTY_FAVORITES;
    return favoriteCacheValue;
  } catch {
    return EMPTY_FAVORITES;
  }
}

function subscribeFavorites(onStoreChange: () => void) {
  window.addEventListener("lodestar-favorites", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("lodestar-favorites", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

async function runTrade(
  query: string,
  setters: {
    setMatches: (matches: TradeMatch[]) => void;
    setLookup: (lookup: TradeLookup | null) => void;
    setTradeError: (error: string | null) => void;
    setTradeLoading: (loading: boolean) => void;
  },
) {
  const trimmed = query.trim();
  if (!trimmed) {
    setters.setMatches([]);
    setters.setLookup(null);
    setters.setTradeError(null);
    return;
  }
  setters.setTradeLoading(true);
  setters.setTradeError(null);
  try {
    const response = await fetch(
      `/api/trade?q=${encodeURIComponent(trimmed)}&commodity=${encodeURIComponent(trimmed)}`,
    );
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "UEX prices unavailable");
    setters.setMatches(payload.matches ?? []);
    setters.setLookup(payload.lookup ?? null);
  } catch (error) {
    setters.setLookup(null);
    setters.setTradeError(error instanceof Error ? error.message : "UEX prices unavailable");
  } finally {
    setters.setTradeLoading(false);
  }
}
