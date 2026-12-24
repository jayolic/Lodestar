import { isUuid, jsonError } from "@/lib/http";
import { getLocation } from "@/lib/patch";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) return jsonError("Invalid location", 400);

  try {
    return Response.json({ location: getLocation(id) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Location not found";
    return jsonError(message, 404);
  }
}
