import snapshot from "@/data/ships-5.0.json";
import grids from "@/data/ship-grids-5.0.json";

export type CargoShip = {
  name: string;
  cargoScu: number;
  manufacturer: string | null;
  role: string | null;
};

type ShipSnapshot = {
  build: string;
  source: string;
  ships: CargoShip[];
};

type GridShip = {
  name: string;
  shortName: string;
  scu: number | null;
};

const data = snapshot as ShipSnapshot;
const gridShips = (grids as { ships: GridShip[] }).ships;

const NAME_ALIASES: Record<string, string> = {
  "greys market shiv": "Grey's Shiv",
};

function shipKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isModuleOrPod(name: string): boolean {
  return /\b(module|pod)\b/i.test(name);
}

function mergeTradeShips(): CargoShip[] {
  const ships = data.ships.map((ship) => ({ ...ship }));
  const known = new Set(ships.map((ship) => shipKey(ship.name)));
  for (const alias of Object.keys(NAME_ALIASES)) known.add(alias);

  for (const grid of gridShips) {
    const scu = grid.scu ?? 0;
    if (!(scu > 0) || isModuleOrPod(grid.name)) continue;
    const alias = NAME_ALIASES[shipKey(grid.name)];
    const key = shipKey(alias ?? grid.name);
    if (known.has(key)) continue;
    ships.push({
      name: grid.name,
      cargoScu: scu,
      manufacturer: null,
      role: null,
    });
    known.add(key);
    known.add(shipKey(grid.name));
  }

  return ships.sort((left, right) => left.name.localeCompare(right.name));
}

const tradeShips = mergeTradeShips();

export function listCargoShips(): CargoShip[] {
  return tradeShips;
}

export function getCargoShip(name: string): CargoShip | null {
  const needle = name.trim().toLowerCase();
  const exact = tradeShips.find((ship) => ship.name.toLowerCase() === needle);
  if (exact) return exact;
  const key = shipKey(NAME_ALIASES[shipKey(name)] ?? name);
  return tradeShips.find((ship) => shipKey(ship.name) === key) ?? null;
}

export function shipCatalogMeta() {
  return {
    build: data.build,
    source: `${data.source}; cargo holds from the UEX vehicle list when the 5.0 extract left the ship out`,
  };
}
