import snapshot from "@/data/ships-5.0.json";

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

const data = snapshot as ShipSnapshot;

export function listCargoShips(): CargoShip[] {
  return data.ships;
}

export function getCargoShip(name: string): CargoShip | null {
  const needle = name.trim().toLowerCase();
  return data.ships.find((ship) => ship.name.toLowerCase() === needle) ?? null;
}

export function shipCatalogMeta() {
  return { build: data.build, source: data.source };
}
