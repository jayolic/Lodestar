import { jsonError } from "@/lib/http";
import { isLocalHost } from "@/lib/telemetry";
import {
  clearTelemetryPassphrase,
  saveTelemetryPassphrase,
  telemetryPassphraseSaved,
} from "@/lib/telemetry-passphrase";

function localRequest(request: Request): boolean {
  return isLocalHost(request.headers.get("host"));
}

function refuseCrossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return jsonError("Cross-site telemetry requests are refused", 403);
  }
  return null;
}

export async function GET(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  if (!localRequest(request)) return jsonError("The saved passphrase stays on this computer.", 403);
  return Response.json({ saved: await telemetryPassphraseSaved() });
}

export async function PUT(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  if (!localRequest(request)) return jsonError("The saved passphrase stays on this computer.", 403);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send the telemetry passphrase", 400);
  }
  const passphrase =
    body !== null && typeof body === "object" && "passphrase" in body && typeof body.passphrase === "string"
      ? body.passphrase
      : "";
  try {
    await saveTelemetryPassphrase(passphrase);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save the passphrase", 400);
  }
  return Response.json({ saved: true });
}

export async function DELETE(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  if (!localRequest(request)) return jsonError("The saved passphrase stays on this computer.", 403);
  await clearTelemetryPassphrase();
  return Response.json({ saved: false });
}
