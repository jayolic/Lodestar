import { jsonError } from "@/lib/http";
import { isLocalHost } from "@/lib/telemetry";
import { spotifyRedirectUri, spotifySnapshot } from "@/lib/spotify";

export async function GET(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) {
    return jsonError("Spotify playback stays on this computer.", 403);
  }
  return Response.json(await spotifySnapshot(spotifyRedirectUri(request)));
}
