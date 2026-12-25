import { cleanQuery, jsonError } from "@/lib/http";
import { getRecipe, listRecipes, qualityEffect, shoppingList } from "@/lib/craft";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = cleanQuery(url.searchParams.get("id"), 80);
  const query = cleanQuery(url.searchParams.get("q"), 80) ?? "";
  try {
    if (id) {
      const recipe = getRecipe(id);
      if (!recipe) return jsonError("Blueprint recipe not found", 404);
      return Response.json({ recipe, quality: qualityEffect([]) });
    }
    const recipes = listRecipes(query);
    const planned = (url.searchParams.get("ids") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 20);
    const planRecipes = planned.map((id) => getRecipe(id)).filter((recipe): recipe is NonNullable<typeof recipe> => recipe != null);
    return Response.json({ recipes, shopping: shoppingList(planRecipes) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Craft data unavailable", 502);
  }
}
