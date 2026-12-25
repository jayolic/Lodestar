import snapshot from "@/data/bodies-5.0.json";

export type ShowLocation = {
  x: number;
  y: number;
  z: number;
  raw: string;
};

export type BodyFix = {
  name: string;
  system: string;
  latitude: number;
  longitude: number;
  heightM: number;
  radiusM: number;
};

type BodyRow = {
  uuid: string;
  name: string;
  system: string;
  type: string;
  x: number;
  y: number;
  z: number;
  radiusM: number | null;
};

const bodies = (snapshot as { bodies: BodyRow[] }).bodies.filter((body) => body.radiusM && body.radiusM > 0);

export function parseShowLocation(text: string): ShowLocation | null {
  const match = text.match(/Coordinates:\s*x:\s*(-?[\d.]+)\s*y:\s*(-?[\d.]+)\s*z:\s*(-?[\d.]+)/i);
  if (!match) return null;
  const x = Number(match[1]);
  const y = Number(match[2]);
  const z = Number(match[3]);
  if (![x, y, z].every((value) => Number.isFinite(value))) return null;
  return { x, y, z, raw: match[0] };
}

export function locateOnBody(fix: ShowLocation): BodyFix | null {
  let best: { body: BodyRow; dist: number } | null = null;
  for (const body of bodies) {
    const dx = fix.x - body.x;
    const dy = fix.y - body.y;
    const dz = fix.z - body.z;
    const dist = Math.hypot(dx, dy, dz);
    if (!best || dist < best.dist) best = { body, dist };
  }
  if (!best || !best.body.radiusM) return null;
  const local = {
    x: fix.x - best.body.x,
    y: fix.y - best.body.y,
    z: fix.z - best.body.z,
  };
  const radial = Math.hypot(local.x, local.y, local.z);
  const latitude = radial === 0 ? 0 : (Math.asin(local.z / radial) * 180) / Math.PI;
  const longitude = (Math.atan2(local.x, local.y) * -180) / Math.PI;
  return {
    name: best.body.name,
    system: best.body.system,
    latitude,
    longitude,
    heightM: radial - best.body.radiusM,
    radiusM: best.body.radiusM,
  };
}

export function surfaceNav(
  from: BodyFix,
  target: { latitude: number; longitude: number; heightM: number },
): { heading: number; distanceM: number; arrivalHeightM: number } {
  const distanceM = haversine(from.latitude, from.longitude, target.latitude, target.longitude, from.radiusM);
  return {
    heading: bearing(from.latitude, from.longitude, target.latitude, target.longitude),
    distanceM,
    arrivalHeightM: from.heightM - target.heightM,
  };
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number, radius: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLat = p2 - p1;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
