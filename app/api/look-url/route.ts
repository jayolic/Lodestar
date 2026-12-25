import { isLocalHost } from "@/lib/telemetry";

export async function GET(request: Request) {
  if (!isLocalHost(request.headers.get("host"))) {
    return Response.json({ url: "" });
  }
  return Response.json({ url: process.env.LODESTAR_LOOK_URL?.trim() || "" });
}
