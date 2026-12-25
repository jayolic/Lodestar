import type { MapBody } from "@/lib/types";

export type OrbitPoint = {
  id: string;
  x: number;
  y: number;
  radius: number;
};

export function planetForBody(bodies: MapBody[], uuid: string | null | undefined): MapBody | null {
  if (!uuid) return null;
  const byId = new Map(bodies.map((body) => [body.uuid, body]));
  let current = byId.get(uuid) ?? null;
  const seen = new Set<string>();
  while (current && !seen.has(current.uuid)) {
    seen.add(current.uuid);
    if (current.type === "Planet") return current;
    current = current.parentUuid ? (byId.get(current.parentUuid) ?? null) : null;
  }
  return null;
}

export function moonsOf(bodies: MapBody[], planetUuid: string): MapBody[] {
  return bodies
    .filter((body) => body.type === "Moon" && body.parentUuid === planetUuid)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function focusPlanetUuid(
  bodies: MapBody[],
  selectedUuid: string | null,
  playerUuid: string | null,
  routeUuids: Array<string | null | undefined> = [],
): string | null {
  const selected = planetForBody(bodies, selectedUuid);
  for (const uuid of routeUuids) {
    const body = uuid ? bodies.find((item) => item.uuid === uuid) : null;
    if (body?.type !== "Moon") continue;
    const planet = planetForBody(bodies, uuid);
    if (planet && planet.uuid !== selected?.uuid) return planet.uuid;
  }
  if (selected) return selected.uuid;
  for (const uuid of routeUuids) {
    const planet = planetForBody(bodies, uuid);
    if (planet) return planet.uuid;
  }
  return planetForBody(bodies, playerUuid)?.uuid ?? null;
}

export function placeMoonsAroundPlanet(
  planet: OrbitPoint,
  moons: OrbitPoint[],
): { moons: OrbitPoint[]; orbitRadius: number } {
  if (moons.length === 0) return { moons, orbitRadius: 0 };
  const moonRadius = Math.max(...moons.map((moon) => moon.radius), 10);
  const orbitRadius = planet.radius + moonRadius + 36 + Math.max(0, moons.length - 2) * 6;
  const start = -Math.PI / 2;
  return {
    orbitRadius,
    moons: moons.map((moon, index) => {
      const angle = start + (index / moons.length) * Math.PI * 2;
      return {
        ...moon,
        x: planet.x + Math.cos(angle) * orbitRadius,
        y: planet.y + Math.sin(angle) * orbitRadius,
      };
    }),
  };
}

export function moonOverlapsPlanet(planet: OrbitPoint, moon: OrbitPoint): boolean {
  const gap = Math.hypot(moon.x - planet.x, moon.y - planet.y);
  return gap < planet.radius + moon.radius + 4;
}
