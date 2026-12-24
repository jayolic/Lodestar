import { Suspense } from "react";
import { OverlayWidgetRoute } from "@/components/overlay-widget-window";

export default function OverlayWidgetPage() {
  return (
    <Suspense fallback={null}>
      <OverlayWidgetRoute />
    </Suspense>
  );
}
