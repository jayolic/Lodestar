import { Suspense } from "react";
import { CockpitRoute } from "@/components/cockpit-panel";

export default function CockpitPage() {
  return (
    <main className="lodestar-shell min-h-dvh px-3 py-3">
      <Suspense fallback={null}>
        <CockpitRoute />
      </Suspense>
    </main>
  );
}
