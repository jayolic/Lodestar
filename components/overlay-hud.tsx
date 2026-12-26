"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/locale-provider";
import { TelemetryReadout } from "@/components/telemetry-readout";
import { displayTitle } from "@/lib/names";
import { formatChance, missionOdds } from "@/lib/odds";
import { loadState, ownedKeys, readSavedRaw } from "@/lib/storage";
import type { TelemetrySnapshot } from "@/lib/telemetry-types";
import type { AcceptedContract, MissionDetail, OwnedBlueprint } from "@/lib/types";

const EMPTY = { owned: [] as OwnedBlueprint[], contracts: [] as AcceptedContract[], showUnreleased: false };
let cached = EMPTY;
let cachedRaw = "";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  const timer = window.setInterval(onStoreChange, 1500);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.clearInterval(timer);
  };
}

function readSaved() {
  const raw = readSavedRaw();
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = loadState();
  return cached;
}

export function OverlayHud({
  contracts,
  owned,
  details,
}: {
  contracts?: AcceptedContract[];
  owned?: OwnedBlueprint[];
  details?: Record<string, MissionDetail[]>;
}) {
  const { t } = useLocale();
  const saved = useSyncExternalStore(subscribe, readSaved, () => EMPTY);
  const savedContracts = contracts ?? saved.contracts;
  const savedOwned = owned ?? saved.owned;
  const [fetchedDetails, setFetchedDetails] = useState<Record<string, MissionDetail[]>>({});
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const loadedDetails = details ?? fetchedDetails;

  const active = useMemo(
    () => savedContracts.filter((contract) => contract.status === "active"),
    [savedContracts],
  );

  useEffect(() => {
    if (details) return;
    let cancelled = false;
    async function load() {
      const next: Record<string, MissionDetail[]> = {};
      for (const contract of active) {
        const response = await fetch(`/api/match?title=${encodeURIComponent(contract.title)}`);
        const payload = await response.json();
        if (response.ok) next[contract.id] = payload.missions ?? [];
      }
      if (!cancelled) setFetchedDetails(next);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [active, details]);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const response = await fetch("/api/telemetry");
        const payload = (await response.json()) as TelemetrySnapshot;
        if (!cancelled) setTelemetry(payload);
      } catch {
        if (!cancelled) setTelemetry(null);
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const keys = ownedKeys(savedOwned);

  return (
    <div
      className="min-h-dvh bg-[#070b10] p-3 text-[#e7eef3]"
      style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}
    >
      <p className="font-mono text-[10px] tracking-[0.22em] text-cyan-200/70 uppercase">{t("whileFlying")}</p>
      <h1 className="text-lg font-semibold">{t("overlayTitle")}</h1>
      <p className="mt-1 text-xs leading-5 text-cyan-50/60">
        {t("overlayHelp")}
      </p>

      <section className="mt-3 rounded-xl border border-cyan-200/20 p-3">
        <h2 className="text-sm font-medium">{t("acceptedContracts")}</h2>
        {active.length === 0 ? (
          <p className="mt-2 text-sm text-cyan-50/65">{t("noContractYet")}</p>
        ) : (
          <ul className="mt-2 space-y-3">
            {active.map((contract) => {
              const matches = loadedDetails[contract.id] ?? [];
              const mission =
                matches.find((item) => contract.missionUuids.includes(item.uuid)) ??
                (matches.length === 1 ? matches[0] : null);
              const odds = mission ? missionOdds(mission.pools, keys) : null;
              return (
                <li key={contract.id}>
                  <p className="text-sm font-medium">{displayTitle(contract.title)}</p>
                  <p className="text-[10px] tracking-[0.14em] text-cyan-200/70 uppercase">{t("blueprintOdds")}</p>
                  {odds ? (
                    <p className="text-xs text-cyan-50/70">
                      {t("stillNeeded", { count: odds.missingCount, chance: formatChance(odds.anyNewChance) })}
                    </p>
                  ) : (
                    <p className="text-xs text-cyan-50/55">
                      {matches.length > 1
                        ? t("pickInMain")
                        : t("lookingOdds")}
                    </p>
                  )}
                  {odds?.pools[0]?.items
                    .filter((item) => !item.owned)
                    .slice(0, 4)
                    .map((item) => (
                      <p key={item.uuid} className="text-xs text-cyan-50/80">
                        {item.name} · {formatChance(item.chance)}
                      </p>
                    ))}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-3 rounded-xl border border-cyan-200/20 p-3">
        <h2 className="mb-2 text-sm font-medium">{t("shipTelemetry")}</h2>
        <TelemetryReadout snapshot={telemetry} />
      </section>
    </div>
  );
}
