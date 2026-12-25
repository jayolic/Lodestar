import { listCargoShips, shipCatalogMeta } from "@/lib/ships";

export async function GET() {
  return Response.json({
    ...shipCatalogMeta(),
    ships: listCargoShips(),
  });
}
