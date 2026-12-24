import { cleanQuery } from "@/lib/http";
import { searchLocations } from "@/lib/patch";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = cleanQuery(url.searchParams.get("q"));
  if (!query) return Response.json({ locations: [] });
  return Response.json({ locations: searchLocations(query) });
}
