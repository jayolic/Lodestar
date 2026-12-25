import { cleanQuery, jsonError } from "@/lib/http";
import { contestedZones, listWikelo, salvageReference } from "@/lib/verse";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    return Response.json({
      wikelo: listWikelo(cleanQuery(url.searchParams.get("q"), 80) ?? ""),
      contested: contestedZones(),
      salvage: salvageReference(),
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Verse data unavailable", 502);
  }
}
