"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { LinkedAnchor } from "@/components/linked-tool";
import { Switch } from "@/components/ui/switch";
import { saveHangarAlert, useHangarAlertEnabled } from "@/components/hangar-alert";
import { useLocale } from "@/components/locale-provider";
import type { HangarLight, HangarShip, HangarStatus } from "@/lib/hangars";

const LIGHT_CLASS: Record<HangarLight, string> = {
  green: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]",
  red: "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]",
  off: "bg-cyan-50/15",
};

type HangarPayload = {
  status: HangarStatus;
  ships: HangarShip[];
  boards: { zone: string; boards: string }[];
  contested?: {
    zones: { name: string; system: string; boards: string; route: string[] }[];
  };
  oddsNote: string;
  guides: { label: string; href: string }[];
};

export function HangarsPanel() {
  const { t } = useLocale();
  const [payload, setPayload] = useState<HangarPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alertOn = useHangarAlertEnabled();

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void fetch("/api/hangars")
        .then(async (response) => {
          if (!response.ok) throw new Error("Hangar status failed");
          return (await response.json()) as HangarPayload;
        })
        .then((next) => {
          if (!cancelled) {
            setPayload(next);
            setError(null);
          }
        })
        .catch(() => {
          if (!cancelled) setError(t("hangarUnavailable"));
        });
    };
    load();
    const timer = window.setInterval(load, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [t]);

  const status = payload?.status;
  const stateLabel =
    status?.access === "open" ? t("hangarOpen") : status?.access === "closed" ? t("hangarClosed") : t("hangarUnknown");

  return (
    <section className="mt-4 space-y-3">
      <h2 className="text-sm font-medium">{t("hangarsTitle")}</h2>
      <p className="text-sm leading-6 text-cyan-50/70">{t("hangarsHelp")}</p>

      <div className="rounded-lg border border-cyan-200/15 p-3">
        <p className="text-sm font-medium">{stateLabel}</p>
        {status?.lightColors ? (
          <div className="mt-3 flex items-center gap-2" aria-label={t("hangarLightsLabel")}>
            {status.lightColors.map((color, index) => (
              <span
                key={`${color}-${index}`}
                className={`size-4 rounded-full border border-cyan-50/20 ${LIGHT_CLASS[color]}`}
                title={color}
              />
            ))}
          </div>
        ) : null}
        {status?.green == null ? (
          <p className="mt-1 text-xs leading-5 text-cyan-50/70">{t("hangarLightsUnknown")}</p>
        ) : status.red === 0 && status.green === 0 ? (
          <p className="mt-1 text-xs leading-5 text-cyan-50/70">{t("hangarLightsReset")}</p>
        ) : status.red === 0 ? (
          <p className="mt-1 text-xs leading-5 text-cyan-50/70">{t("hangarLightsOpen", { green: status.green })}</p>
        ) : (
          <p className="mt-1 text-xs leading-5 text-cyan-50/70">{t("hangarLightsClosed", { green: status.green, red: status.red ?? 0 })}</p>
        )}
        {status?.nextChangeAt ? (
          <p className="mt-1 text-xs text-cyan-50/60">
            {t("hangarNextChange", { time: new Date(status.nextChangeAt).toLocaleString() })}
          </p>
        ) : null}
        {status ? <p className="mt-2 text-xs leading-5 text-cyan-50/55">{t("hangarTimerNote")}</p> : null}
        {error ? <p className="mt-2 text-xs text-amber-100">{error}</p> : null}
        <label className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span>{t("hangarAlertOption")}</span>
          <Switch
            checked={alertOn}
            aria-label={t("hangarAlertOption")}
            onCheckedChange={(checked) => {
              saveHangarAlert(checked);
            }}
          />
        </label>
        <p className="mt-1 text-xs leading-5 text-cyan-50/55">{t("hangarAlertHelp")}</p>
      </div>

      <div className="rounded-lg border border-cyan-200/15 p-3">
        <h3 className="text-sm font-medium">{t("hangarShips")}</h3>
        <p className="mt-1 text-xs leading-5 text-cyan-50/55">{t("hangarOdds")}</p>
        <ul className="mt-2 space-y-1 text-sm">
          {(payload?.ships ?? []).map((ship) => (
            <li key={ship.name} className="flex items-start justify-between gap-3">
              <span>
                {ship.name}
                <span className="block text-xs text-cyan-50/55">{ship.builds}</span>
              </span>
              <span className="shrink-0 font-mono text-xs">{ship.chance}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg border border-cyan-200/15 p-3">
        <h3 className="text-sm font-medium">{t("hangarBoards")}</h3>
        <ul className="mt-2 space-y-1 text-sm">
          {(payload?.boards ?? []).map((board) => (
            <li key={board.zone}>
              <span className="text-cyan-50/55">{board.zone}</span>
              <span className="block">{board.boards}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">Contested-zone routes</h3>
        {(payload?.contested?.zones ?? []).map((zone) => (
          <div key={zone.name} className="rounded-lg border border-cyan-200/15 px-3 py-2">
            <p className="text-sm font-medium">
              {zone.name} · {zone.boards}
            </p>
            <p className="text-xs text-cyan-50/55">{zone.system}</p>
            <ol className="mt-1 list-decimal pl-4 text-xs text-cyan-50/70">
              {zone.route.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        {(payload?.guides ?? []).map((guide) => (
          <LinkedAnchor
            key={guide.href}
            href={guide.href}
            name={guide.href.includes("Contested") ? t("contestedGuide") : t("hangarGuide")}
            className="inline-flex items-center gap-2 text-sm text-cyan-100 underline-offset-2 hover:underline"
          >
            <ExternalLink className="size-3.5" />
            {guide.href.includes("Contested") ? t("contestedGuide") : t("hangarGuide")}
          </LinkedAnchor>
        ))}
      </div>
    </section>
  );
}
