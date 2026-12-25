import { jsonError } from "@/lib/http";
import { isCockpitControl, normalizeGameKey } from "@/lib/game-keys";
import { pressGameKey } from "@/lib/press-key";
import { isLocalHost } from "@/lib/telemetry";

function refuseCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return jsonError("Cross-site key presses are refused", 403);
  }
  return null;
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  if (!isLocalHost(request.headers.get("host"))) {
    return jsonError("Key presses stay on the computer running Lodestar.", 403);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send the control and the key", 400);
  }
  const control =
    body !== null && typeof body === "object" && "control" in body && typeof body.control === "string" ? body.control : "";
  const key = body !== null && typeof body === "object" && "key" in body && typeof body.key === "string" ? body.key : "";
  if (!isCockpitControl(control) || !normalizeGameKey(key)) {
    return jsonError("Choose a cockpit control and a key from your own binds.", 400);
  }
  try {
    const result = await pressGameKey(key);
    if (!result.ok) return jsonError(result.error ?? "Could not press that key", 409);
    return Response.json({ ok: true, control, key: normalizeGameKey(key) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not press that key", 500);
  }
}
