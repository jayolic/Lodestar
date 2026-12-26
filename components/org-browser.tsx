"use client";

import { ChevronLeft, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export const ORG_HOME = "https://fleetyards.net/";

type OrgWebView = HTMLElement & {
  src: string;
  goBack: () => void;
  reload: () => void;
  canGoBack: () => boolean;
  getURL: () => string;
  loadURL: (url: string) => Promise<void>;
};

function subscribeDesktop() {
  return () => {};
}

function desktopSnapshot() {
  return Boolean(window.lodestar?.desktop);
}

function serverDesktopSnapshot() {
  return false;
}

export function OrgBrowser() {
  const viewRef = useRef<OrgWebView | null>(null);
  const desktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, serverDesktopSnapshot);
  const [address, setAddress] = useState(ORG_HOME);
  const [canGoBack, setCanGoBack] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const view = viewRef.current;
    if (!desktop || !view) return;

    const sync = () => {
      try {
        setAddress(view.getURL() || ORG_HOME);
        setCanGoBack(view.canGoBack());
      } catch {
        // The guest view is not ready yet.
      }
    };
    const onFail = (event: Event) => {
      const detail = event as Event & { errorDescription?: string; validatedURL?: string; isMainFrame?: boolean };
      if (detail.isMainFrame === false) return;
      setError(detail.errorDescription || "FleetYards did not load.");
    };
    const onReady = () => {
      setError(null);
      sync();
    };

    view.addEventListener("did-navigate", sync);
    view.addEventListener("did-navigate-in-page", sync);
    view.addEventListener("did-finish-load", onReady);
    view.addEventListener("did-fail-load", onFail);
    return () => {
      view.removeEventListener("did-navigate", sync);
      view.removeEventListener("did-navigate-in-page", sync);
      view.removeEventListener("did-finish-load", onReady);
      view.removeEventListener("did-fail-load", onFail);
    };
  }, [desktop]);

  function goBack() {
    const view = viewRef.current;
    if (!view?.canGoBack()) return;
    view.goBack();
  }

  function reload() {
    setError(null);
    viewRef.current?.reload();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="inline-flex size-7 items-center justify-center rounded-sm border border-cyan-200/20 text-cyan-50/80 disabled:opacity-40"
          onClick={goBack}
          disabled={!desktop || !canGoBack}
          aria-label="Back"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          className="inline-flex size-7 items-center justify-center rounded-sm border border-cyan-200/20 text-cyan-50/80 disabled:opacity-40"
          onClick={reload}
          disabled={!desktop}
          aria-label="Reload"
        >
          <RotateCw className="size-3.5" />
        </button>
        <div className="min-w-0 flex-1 truncate rounded-sm border border-cyan-200/20 bg-black/30 px-2 py-1 font-mono text-[11px] text-cyan-50/80">
          {address}
        </div>
      </div>
      {desktop ? (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-sm border border-cyan-200/20 bg-black">
          <webview
            ref={(node) => {
              viewRef.current = node as OrgWebView | null;
            }}
            src={ORG_HOME}
            partition="persist:fleetyards-org"
            className="absolute inset-0 h-full w-full"
          />
          {error ? (
            <p className="absolute inset-x-0 bottom-0 bg-[#071018]/95 px-3 py-2 text-xs text-amber-100">{error}</p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm leading-6 text-cyan-50/70">
          Org opens FleetYards in the Lodestar desktop app. A browser page cannot frame FleetYards, and Lodestar does
          not strip the site&apos;s framing headers.
        </p>
      )}
    </div>
  );
}
