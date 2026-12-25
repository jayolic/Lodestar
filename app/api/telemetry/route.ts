import { jsonError } from "@/lib/http";
import {
  connectTelemetry,
  disconnectTelemetry,
  isLocalHost,
  isPrivateHost,
  remoteTelemetrySnapshot,
  telemetrySnapshot,
} from "@/lib/telemetry";
import { readTelemetryPassphrase, saveTelemetryPassphrase } from "@/lib/telemetry-passphrase";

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
  if (!isPrivateHost(request.headers.get("host"))) {
    return Response.json(remoteTelemetrySnapshot());
  }
  return Response.json(telemetrySnapshot());
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  if (!localRequest(request)) {
    return jsonError("Ship telemetry only works when Lodestar is running on the same computer as Star Citizen.", 409);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Send the telemetry passphrase", 400);
  }
  const typed =
    body !== null && typeof body === "object" && "passphrase" in body && typeof body.passphrase === "string"
      ? body.passphrase
      : "";
  const passphrase = typed || (await readTelemetryPassphrase()) || "";
  if (!/^[\x20-\x7E]{1,128}$/.test(passphrase)) {
    return jsonError("Passphrase must be 1 to 128 plain characters", 400);
  }

  const snapshot = await connectTelemetry(passphrase);
  if (typed) await saveTelemetryPassphrase(typed);
  return Response.json(snapshot);
}

export async function DELETE(request: Request) {
  const blocked = refuseCrossSite(request);
  if (blocked) return blocked;
  if (!localRequest(request)) {
    return jsonError("Ship telemetry only works when Lodestar is running on the same computer as Star Citizen.", 409);
  }
  disconnectTelemetry();
  return Response.json(telemetrySnapshot());
}
