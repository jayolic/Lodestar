import type { MapBody, MapPlace, StarSystemId } from "@/lib/types";

export type TradeEndpoint = {
  uuid: string | null;
  label: string;
  system: StarSystemId | null;
  bodyName: string | null;
};

export function placeKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

export function systemId(value: string | null | undefined): StarSystemId | null {
  const key = (value ?? "").trim().toLowerCase();
  if (key === "stanton" || key === "pyro" || key === "nyx") return key;
  return null;
}

export function resolveTradeBody(
  place: string,
  bodies: MapBody[],
  places: MapPlace[],
): MapBody | null {
  const needle = placeKey(place);
  if (!needle) return null;

  const named = bodies.find((body) => placeKey(body.name) === needle);
  if (named) return drawableBody(named, bodies);

  const found =
    places.find((item) => placeKey(item.name) === needle) ??
    places.find((item) => item.path.some((part) => placeKey(part) === needle));
  if (!found) return null;

  const direct = bodies.find((body) => body.uuid === found.uuid);
  if (direct) return drawableBody(direct, bodies);

  const byId = new Map(bodies.map((body) => [body.uuid, body]));
  const placeById = new Map(places.map((item) => [item.uuid, item]));
  let parentUuid = found.parentUuid;
  const seen = new Set<string>();
  while (parentUuid && !seen.has(parentUuid)) {
    seen.add(parentUuid);
    const parentBody = byId.get(parentUuid);
    if (parentBody) return drawableBody(parentBody, bodies);
    parentUuid = placeById.get(parentUuid)?.parentUuid ?? null;
  }

  const pathHit = [...found.path]
    .reverse()
    .map((part) => bodies.find((body) => placeKey(body.name) === placeKey(part) && body.type !== "Star"))
    .find(Boolean);
  return pathHit ? drawableBody(pathHit, bodies) : null;
}

export function resolveTradeEndpoint(
  place: string,
  system: string | null,
  bodies: MapBody[],
  places: MapPlace[],
  fallbacks: Array<string | null | undefined> = [],
): TradeEndpoint {
  const body =
    resolveTradeBody(place, bodies, places) ??
    fallbacks.map((name) => (name ? resolveTradeBody(name, bodies, places) : null)).find(Boolean) ??
    null;
  return {
    uuid: body?.uuid ?? null,
    label: place,
    system: body?.system ?? systemId(system),
    bodyName: body?.name ?? null,
  };
}

function drawableBody(body: MapBody, bodies: MapBody[]): MapBody {
  if (body.type === "Planet" || body.type === "Moon" || body.type === "Star" || body.type === "Manmade" || body.jump) {
    return body;
  }
  const parent = body.parentUuid ? bodies.find((item) => item.uuid === body.parentUuid) : null;
  return parent ?? body;
}
