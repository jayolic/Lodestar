import { Suspense } from "react";
import { CockpitRoute } from "@/components/cockpit-panel";

export default function CockpitPage() {
  return (
    <main className="lodestar-shell flex min-h-dvh flex-col px-2 py-2">
      <Suspense fallback={null}>
        <CockpitRoute />
      </Suspense>
    </main>
  );
}
