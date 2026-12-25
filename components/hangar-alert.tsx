"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocale } from "@/components/locale-provider";
import { HANGAR_ALERT_DISMISS_MS, hangarAlertDue, type HangarStatus } from "@/lib/hangars";

export const HANGAR_ALERT_KEY = "lodestar.hangarAlert.v1";

export function loadHangarAlert(): boolean {
  try {
    return window.localStorage.getItem(HANGAR_ALERT_KEY) === "on";
  } catch {
    return false;
  }
}

export function saveHangarAlert(enabled: boolean) {
  window.localStorage.setItem(HANGAR_ALERT_KEY, enabled ? "on" : "off");
  window.dispatchEvent(new Event("lodestar-hangar-alert"));
}

function subscribeHangarAlert(onStoreChange: () => void) {
  window.addEventListener("lodestar-hangar-alert", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("lodestar-hangar-alert", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function useHangarAlertEnabled() {
  return useSyncExternalStore(subscribeHangarAlert, loadHangarAlert, () => false);
}

export function HangarAlertHost() {
  const { t } = useLocale();
  const enabled = useHangarAlertEnabled();
  const [visible, setVisible] = useState(false);
  const [opensAt, setOpensAt] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let hideTimer: number | undefined;
    const seenKey = "lodestar.hangarAlert.seen";

    const check = () => {
      void fetch("/api/hangars")
        .then(async (response) => {
          if (!response.ok) throw new Error("Hangar status failed");
          return (await response.json()) as { status: HangarStatus };
        })
        .then((payload) => {
          if (cancelled) return;
          const status = payload.status;
          if (!hangarAlertDue(Date.now(), status.opensAt, status.access) || !status.opensAt) return;
          if (window.sessionStorage.getItem(seenKey) === status.opensAt) return;
          window.sessionStorage.setItem(seenKey, status.opensAt);
          setOpensAt(status.opensAt);
          setVisible(true);
          if (hideTimer) window.clearTimeout(hideTimer);
          hideTimer = window.setTimeout(() => setVisible(false), HANGAR_ALERT_DISMISS_MS);
        })
        .catch(() => undefined);
    };

    check();
    const timer = window.setInterval(check, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [enabled]);

  if (!enabled || !visible) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-amber-200/40 bg-[#121820] px-3 py-3 text-sm text-amber-50 shadow-lg"
    >
      <p className="font-medium">{t("hangarAlertTitle")}</p>
      <p className="mt-1 text-xs leading-5 text-amber-50/80">
        {opensAt ? t("hangarAlertBody", { time: new Date(opensAt).toLocaleTimeString() }) : t("hangarAlertBodySoon")}
      </p>
      <p className="mt-1 text-xs text-amber-50/60">{t("hangarAlertDismiss")}</p>
    </div>
  );
}
