import { cleanQuery, jsonError } from "@/lib/http";
import { listCommodities, lookupCommodity } from "@/lib/uex";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = cleanQuery(url.searchParams.get("q"), 40);
  const commodity = cleanQuery(url.searchParams.get("commodity"), 40);

  if (commodity && !/^[\w ()'-]+$/.test(commodity)) {
    return jsonError("Invalid commodity", 400);
  }

  try {
    const commodities = await listCommodities();
    const matches = query
      ? commodities.filter((item) => item.name.toLowerCase().includes(query.toLowerCase())).slice(0, 12)
      : [];
    const lookup = commodity ? await lookupCommodity(commodity) : null;
    return Response.json({
      source: "UEX Corp",
      matches,
      lookup,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UEX API unavailable";
    return jsonError(message, 502);
  }
}
