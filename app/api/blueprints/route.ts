import { cleanPage, cleanQuery, jsonError } from "@/lib/http";
import { searchBlueprints } from "@/lib/patch";

export async function GET(request: Request) {
  const url = new URL(request.url);

  try {
    const result = searchBlueprints({
      query: cleanQuery(url.searchParams.get("q")),
      type: cleanQuery(url.searchParams.get("type"), 40),
      page: cleanPage(url.searchParams.get("page")),
    });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "5.0 blueprint data unavailable";
    return jsonError(message, 502);
  }
}
