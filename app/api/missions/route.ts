import { cleanPage, cleanQuery, isUuid, jsonError } from "@/lib/http";
import { searchMissions } from "@/lib/patch";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const location = cleanQuery(url.searchParams.get("location"), 36);
  if (location && !isUuid(location)) return jsonError("Invalid location", 400);

  try {
    const result = searchMissions({
      query: cleanQuery(url.searchParams.get("q")),
      giver: cleanQuery(url.searchParams.get("giver")),
      system: cleanQuery(url.searchParams.get("system"), 24),
      location,
      blueprint: cleanQuery(url.searchParams.get("blueprint")),
      includeUnreleased: url.searchParams.get("unreleased") === "1",
      page: cleanPage(url.searchParams.get("page")),
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "5.0 contract data unavailable";
    return jsonError(message, 502);
  }
}
