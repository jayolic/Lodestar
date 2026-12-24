import { isUuid, jsonError } from "@/lib/http";
import { getMission } from "@/lib/patch";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) return jsonError("Invalid mission", 400);

  try {
    const mission = getMission(id);
    return Response.json({ mission });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Contract not found";
    return jsonError(message, 404);
  }
}
