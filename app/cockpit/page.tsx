import { Suspense } from "react";
import { CockpitRoute } from "@/components/cockpit-panel";

export default function CockpitPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-4">
      <Suspense fallback={null}>
        <CockpitRoute />
      </Suspense>
    </main>
  );
}
