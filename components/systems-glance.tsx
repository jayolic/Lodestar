"use client";

import { useEffect, useState } from "react";
import type { HangarStatus } from "@/lib/hangars";

export function SystemsGlance({
  location,
  playerLabel,
  ownedCount,
  contractCount,
  gameLogLabel,
  onOpenHangars,
  onOpenTrade,
}: {
  location: string | null;
  playerLabel: string | null;
  ownedCount: number;
  contractCount: number;
  gameLogLabel: string;
  onOpenHangars: () => void;
  onOpenTrade: () => void;
}) {
  const [hangar, setHangar] = useState<HangarStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/hangars")
      .then(async (response) => {
        const payload = (await response.json()) as { status?: HangarStatus };
        if (!cancelled) setHangar(payload.status ?? null);
      })
      .catch(() => {
        if (!cancelled) setHangar(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <aside className="lodestar-glance hidden w-[15.5rem] shrink-0 flex-col gap-3 overflow-y-auto border-l border-cyan-200/15 px-3 py-3 xl:flex">
      <section>
        <p className="sc-label text-cyan-200/70">Where you are</p>
        <p className="mt-2 text-lg leading-tight text-cyan-50">{playerLabel ?? location ?? "No place reported"}</p>
        <p className="mt-1 text-[11px] text-cyan-50/50">Game.log names the last place. Telemetry can replace it when connected.</p>
      </section>
      <section className="lodestar-stat">
        <p className="sc-label text-cyan-200/70">Personal odds</p>
        <dl className="mt-2 space-y-1 text-sm">
          <div className="flex justify-between gap-2">
            <dt className="text-cyan-50/55">Pinned</dt>
            <dd>{contractCount}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-cyan-50/55">Owned</dt>
            <dd>{ownedCount}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-cyan-50/55">Game.log</dt>
            <dd className="text-right text-xs">{gameLogLabel}</dd>
          </div>
        </dl>
      </section>
      <section className="lodestar-stat">
        <p className="sc-label text-cyan-200/70">Hangar watch</p>
        <p className="mt-2 text-sm uppercase tracking-[0.14em] text-cyan-50">
          {hangar ? hangar.access : "Checking"}
        </p>
        <p className="mt-1 text-[11px] leading-4 text-cyan-50/55">{hangar?.lights ?? "Reading the community hangar timer."}</p>
        <button type="button" className="lodestar-mode mt-2" onClick={onOpenHangars}>
          Open Exec Hangars
        </button>
      </section>
      <section className="lodestar-stat">
        <p className="sc-label text-cyan-200/70">Trade glance</p>
        <p className="mt-2 text-sm text-cyan-50">Hold-sized routes</p>
        <p className="mt-1 text-[11px] leading-4 text-cyan-50/55">
          Open Trade, pick a ship, and compare UEX buy and sell prices. Lodestar does not invent a best route here.
        </p>
        <button type="button" className="lodestar-mode mt-2" onClick={onOpenTrade}>
          Open trade
        </button>
      </section>
    </aside>
  );
}
