import { jsonError } from "@/lib/http";
import { beginSpotifyLogin, isSpotifyClientId, readSpotifyClientId, spotifyRedirectUri } from "@/lib/spotify";
import { isLocalHost } from "@/lib/telemetry";

export async function POST(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) {
    return jsonError("Spotify login stays on this computer.", 403);
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return jsonError("Cross-site Spotify requests are refused", 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send the Spotify Client ID", 400);
  }
  const posted =
    body !== null && typeof body === "object" && "clientId" in body && typeof body.clientId === "string"
      ? body.clientId.trim()
      : "";
  const clientId = posted || (await readSpotifyClientId()) || "";
  if (!isSpotifyClientId(clientId)) return jsonError("Enter the Client ID from the Spotify developer dashboard.", 400);
  try {
    const redirectUri = spotifyRedirectUri(request);
    const authorizeUrl = await beginSpotifyLogin(clientId, redirectUri);
    return Response.json({ authorizeUrl, redirectUri });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Spotify login could not start.", 502);
  }
}
