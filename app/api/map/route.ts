import { jsonError } from "@/lib/http";
import { getGalaxy, getSystemMap } from "@/lib/patch";
import { isStarSystem } from "@/lib/wiki";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const system = url.searchParams.get("system") ?? "stanton";

  try {
    if (system === "galaxy") {
      return Response.json({ systems: getGalaxy() });
    }
    if (!isStarSystem(system)) return jsonError("Unknown system", 400);
    return Response.json(getSystemMap(system));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Map unavailable";
    return jsonError(message, 502);
  }
}
