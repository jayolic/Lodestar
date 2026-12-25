import { jsonError } from "@/lib/http";
import { controlSpotify, type SpotifyAction } from "@/lib/spotify";
import { isLocalHost } from "@/lib/telemetry";

const ACTIONS = new Set<SpotifyAction>(["play", "pause", "next", "previous"]);

export async function POST(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) {
    return jsonError("Spotify playback stays on this computer.", 403);
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return jsonError("Cross-site Spotify requests are refused", 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send a Spotify playback action", 400);
  }
  const action =
    body !== null && typeof body === "object" && "action" in body && typeof body.action === "string"
      ? body.action
      : "";
  if (!ACTIONS.has(action as SpotifyAction)) return jsonError("Use play, pause, next, or previous.", 400);
  try {
    await controlSpotify(action as SpotifyAction);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Spotify did not change the song.", 409);
  }
}
