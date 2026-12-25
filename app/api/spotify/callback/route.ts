import { finishSpotifyLogin } from "@/lib/spotify";
import { isLocalHost } from "@/lib/telemetry";

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function page(message: string, status: number) {
  return new Response(
    `<!doctype html><html><body style="font-family:sans-serif;background:#070b10;color:#e7eef3;padding:2rem"><p>${escapeHtml(message)}</p></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

export async function GET(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) {
    return page("Spotify login stays on this computer.", 403);
  }
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) return page("Spotify login was cancelled.", 400);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!code || !state) return page("Spotify login did not return a code.", 400);
  try {
    await finishSpotifyLogin(code, state);
    return page("Spotify is connected. You can close this window and return to Lodestar.", 200);
  } catch (failure) {
    return page(failure instanceof Error ? failure.message : "Spotify login failed.", 400);
  }
}
