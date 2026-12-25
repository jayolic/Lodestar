import { cleanQuery, jsonError } from "@/lib/http";
import { listHaulingMissions } from "@/lib/hauling";

export async function GET(request: Request) {
  const url = new URL(request.url);
  try {
    return Response.json({ missions: listHaulingMissions(cleanQuery(url.searchParams.get("q"), 80) ?? "") });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Hauling data unavailable", 502);
  }
}
