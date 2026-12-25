"use client";

import { useLocale } from "@/components/locale-provider";
import { bodyImageSrc } from "@/lib/body-images";
import type { MessageKey } from "@/lib/messages";
import type { MapPlace } from "@/lib/types";

const GROUPS: { label: MessageKey; types: string[] }[] = [
  { label: "cities", types: ["LandingZone"] },
  { label: "stations", types: ["Manmade", "Jump"] },
  { label: "moons", types: ["Moon"] },
  { label: "outposts", types: ["Outpost"] },
  { label: "other", types: [] },
];

export function BodyLocations({
  name,
  type,
  system,
  parent,
  places,
  loading,
  error,
  onPick,
  onClose,
  onBack,
}: {
  name: string;
  type: string;
  system: string;
  parent?: string | null;
  places: MapPlace[];
  loading?: boolean;
  error?: string | null;
  onPick: (place: MapPlace) => void;
  onClose: () => void;
  onBack?: () => void;
}) {
  const { t } = useLocale();
  const image = bodyImageSrc(name);
  const grouped = GROUPS.map((group) => ({
    ...group,
    items: places.filter((place) =>
      group.types.length === 0
        ? !GROUPS.some((other) => other.types.includes(place.type))
        : group.types.includes(place.type),
    ),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="absolute right-3 bottom-3 left-3 max-h-[min(28rem,70%)] overflow-auto rounded-xl border border-cyan-200/20 bg-[#0b1218]/95 p-3 shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="size-14 shrink-0 rounded-full object-cover" />
          ) : null}
          <div className="min-w-0">
            <p className="font-mono text-[10px] tracking-[0.18em] text-cyan-200/60 uppercase">{type}</p>
            <h2 className="truncate text-base font-medium">{name}</h2>
            <p className="text-xs text-cyan-50/60">{[parent, system].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          {onBack ? (
            <button type="button" className="rounded-md px-2 py-1 text-xs text-cyan-100/80 hover:bg-white/5" onClick={onBack}>
              {t("back")}
            </button>
          ) : null}
          <button type="button" className="rounded-md px-2 py-1 text-xs text-cyan-100/80 hover:bg-white/5" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </div>
      {error ? <p className="mt-2 text-xs text-amber-100">{error}</p> : null}
      {loading ? <p className="mt-2 text-xs text-cyan-50/60">{t("loadingLocations")}</p> : null}
      {!loading && places.length === 0 ? (
        <p className="mt-2 text-xs text-cyan-50/60">{t("noLocations")}</p>
      ) : null}
      {grouped.map((group) => (
        <div key={group.label} className="mt-3">
          <p className="font-mono text-[10px] tracking-[0.16em] text-cyan-200/55 uppercase">
            {t(group.label)} · {group.items.length}
          </p>
          <ul className="mt-1 grid gap-1 sm:grid-cols-2">
            {group.items.map((place) => (
              <li key={place.uuid}>
                <button
                  type="button"
                  className="w-full rounded-md px-2 py-1 text-left text-xs text-cyan-50/85 hover:bg-cyan-200/10"
                  onClick={() => onPick(place)}
                >
                  {place.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="mt-3 text-[10px] leading-4 text-cyan-100/45">
        {t("locationCredit")}
      </p>
    </div>
  );
}
