import { Suspense } from "react";
import { CockpitRoute } from "@/components/cockpit-panel";

export default function CockpitPage() {
  return (
    <main className="lodestar-shell flex h-dvh flex-col overflow-auto px-2 py-2">
      <Suspense fallback={null}>
        <CockpitRoute />
      </Suspense>
    </main>
  );
}
