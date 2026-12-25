import { jsonError } from "@/lib/http";
import { disconnectSpotify } from "@/lib/spotify";
import { isLocalHost } from "@/lib/telemetry";

export async function POST(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) {
    return jsonError("Spotify login stays on this computer.", 403);
  }
  await disconnectSpotify();
  return Response.json({ ok: true });
}
