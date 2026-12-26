import { cleanQuery, jsonError } from "@/lib/http";
import {
  getOre,
  listMiningPlaces,
  listOres,
  loadoutAdvice,
  lookupSignature,
  miningMeta,
  rockScanHelp,
  SALVAGE_REFERENCE,
  SALVAGE_SHIPS,
  signatureTable,
} from "@/lib/mining";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = cleanQuery(url.searchParams.get("q"), 40) ?? "";
  const oreName = cleanQuery(url.searchParams.get("ore"), 40);
  const signature = Number(url.searchParams.get("signature"));
  const mass = Number(url.searchParams.get("mass"));
  const resistance = Number(url.searchParams.get("resistance"));
  const instability = Number(url.searchParams.get("instability"));
  try {
    const ore = oreName ? getOre(oreName) : null;
    return Response.json({
      meta: miningMeta(),
      ores: listOres(query),
      places: listMiningPlaces(query),
      signatures: signatureTable(),
      ore,
      signature: Number.isFinite(signature) ? lookupSignature(signature) : [],
      scan: rockScanHelp({
        signature: Number.isFinite(signature) ? signature : null,
        mass: Number.isFinite(mass) ? mass : null,
        resistance: Number.isFinite(resistance) ? resistance : null,
        instability: Number.isFinite(instability) ? instability : null,
        composition: oreName,
      }),
      advice: oreName ? loadoutAdvice({ ore: oreName, resistance: Number.isFinite(resistance) ? resistance : null, instability: Number.isFinite(instability) ? instability : null, ship: cleanQuery(url.searchParams.get("ship"), 40) }) : null,
      salvage: SALVAGE_REFERENCE,
      salvageShips: SALVAGE_SHIPS,
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Mining data unavailable", 502);
  }
}
