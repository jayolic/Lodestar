"use client";

import { createContext, useCallback, useContext, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { embedModeFor, isSafeHttpUrl, type LinkedToolTarget } from "@/lib/linked-tools";

type LinkedToolContextValue = {
  openLinkedTool: (target: LinkedToolTarget) => void;
};

const LinkedToolContext = createContext<LinkedToolContextValue | null>(null);

export function useLinkedTool() {
  const value = useContext(LinkedToolContext);
  if (!value) {
    return {
      openLinkedTool: (target: LinkedToolTarget) => {
        if (typeof window !== "undefined") window.open(target.href, "_blank", "noopener,noreferrer");
      },
    };
  }
  return value;
}

export function LinkedToolProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<LinkedToolTarget | null>(null);

  const openLinkedTool = useCallback((target: LinkedToolTarget) => {
    if (!isSafeHttpUrl(target.href)) return;
    const desktop = typeof window !== "undefined" ? window.lodestar : undefined;
    if (desktop?.openToolWindow) {
      void desktop.openToolWindow(target.href, target.name).then((opened) => {
        if (!opened) setView(target);
      });
      return;
    }
    setView(target);
  }, []);

  const value = useMemo(() => ({ openLinkedTool }), [openLinkedTool]);

  return (
    <LinkedToolContext.Provider value={value}>
      {children}
      {view ? <LinkedToolViewer target={view} onClose={() => setView(null)} /> : null}
    </LinkedToolContext.Provider>
  );
}

export function LinkedAnchor({
  href,
  name,
  className,
  children,
}: {
  href: string;
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const { openLinkedTool } = useLinkedTool();
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    openLinkedTool({ href, name });
  }
  return (
    <a href={href} className={className} onClick={onClick}>
      {children}
    </a>
  );
}

function LinkedToolViewer({ target, onClose }: { target: LinkedToolTarget; onClose: () => void }) {
  const mode = embedModeFor(target.href);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#03070b]/95 p-3">
      <div className="mb-2 flex items-center gap-2">
        <p className="sc-label text-cyan-200/70">Lodestar tool</p>
        <p className="min-w-0 flex-1 truncate text-sm">{target.name}</p>
        <button type="button" className="rounded-sm border border-cyan-200/20 px-2 py-1 text-xs" onClick={onClose}>
          Close
        </button>
      </div>
      {mode === "iframe" ? (
        <iframe title={target.name} src={target.href} className="min-h-0 flex-1 rounded-sm border border-cyan-200/20 bg-black" />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-start justify-center gap-3 rounded-sm border border-cyan-200/20 bg-[#071018] p-6">
          <p className="text-sm text-cyan-50">
            {target.name} blocked embedding, so Lodestar cannot show that site inside this page.
          </p>
          <p className="break-all text-xs text-cyan-50/60">{target.href}</p>
          <p className="text-xs text-cyan-50/60">
            On the Windows app, Lodestar opens this site in its own Lodestar window instead of a separate browser.
          </p>
        </div>
      )}
    </div>
  );
}
