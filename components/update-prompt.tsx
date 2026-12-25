"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/locale-provider";
import { shouldOfferUpdate, type UpdateCheck } from "@/lib/update";

const SEEN_KEY = "lodestar.updatePrompt.seen";

async function readUpdateCheck(): Promise<UpdateCheck> {
  const desktop = window.lodestar?.checkUpdate;
  if (desktop) return (await desktop()) as UpdateCheck;
  const response = await fetch("/api/update");
  if (!response.ok) throw new Error("Update check failed");
  return (await response.json()) as UpdateCheck;
}

export function UpdatePrompt() {
  const { t } = useLocale();
  const [offer, setOffer] = useState<UpdateCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void readUpdateCheck()
      .then((result) => {
        if (cancelled || !shouldOfferUpdate(result) || !result.latestVersion) return;
        if (window.sessionStorage.getItem(SEEN_KEY) === result.latestVersion) return;
        setOffer(result);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!offer?.latestVersion) return null;

  const keepCurrent = () => {
    window.sessionStorage.setItem(SEEN_KEY, offer.latestVersion ?? "");
    setOffer(null);
    setNote(null);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lodestar-update-title"
        className="w-[min(24rem,calc(100vw-2rem))] rounded-lg border border-cyan-200/25 bg-[#121820] p-4 text-sm text-cyan-50 shadow-lg"
      >
        <p id="lodestar-update-title" className="font-medium">
          {t("updatePromptTitle")}
        </p>
        <p className="mt-2 text-xs leading-5 text-cyan-50/75">
          {t("updatePromptBody", { latest: offer.latestVersion, current: offer.currentVersion })}
        </p>
        {note ? <p className="mt-2 text-xs leading-5 text-amber-100">{note}</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={busy}
            onClick={() => {
              if (!offer.canInstall || !window.lodestar?.installUpdate) {
                setNote(t("updateNeedsDesktop", { current: offer.currentVersion }));
                return;
              }
              setBusy(true);
              void window.lodestar
                .installUpdate()
                .then((result) => {
                  if (!result.installed) {
                    setNote(result.message || t("updateFailed"));
                    setBusy(false);
                  }
                })
                .catch(() => {
                  setNote(t("updateFailed"));
                  setBusy(false);
                });
            }}
          >
            {t("updateNow")}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={keepCurrent}>
            {t("keepCurrent")}
          </Button>
        </div>
      </div>
    </div>
  );
}
