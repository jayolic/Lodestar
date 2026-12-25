import { cleanQuery, jsonError } from "@/lib/http";
import { findShops } from "@/lib/shops";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = cleanQuery(url.searchParams.get("q"), 80);
  if (!query) return jsonError("Search for an item, ship, or component", 400);
  try {
    const listings = await findShops(query);
    return Response.json({ source: "UEX Corp", listings });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "UEX shop data unavailable", 502);
  }
}
