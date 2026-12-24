import { isBlueprintId, jsonError } from "@/lib/http";
import { getBlueprint } from "@/lib/patch";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isBlueprintId(id)) return jsonError("Invalid blueprint", 400);

  try {
    const blueprint = getBlueprint(id);
    return Response.json({ blueprint });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Blueprint not found";
    return jsonError(message, 404);
  }
}
