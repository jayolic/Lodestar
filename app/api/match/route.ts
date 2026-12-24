import { cleanQuery, jsonError } from "@/lib/http";
import { matchMissions } from "@/lib/patch";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const title = cleanQuery(url.searchParams.get("title"), 120);
  if (!title) return jsonError("Missing title", 400);

  try {
    const result = matchMissions(title);
    return Response.json({ title, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not match contract";
    return jsonError(message, 502);
  }
}
