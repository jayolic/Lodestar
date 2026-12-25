import snapshot from "@/data/alpha-5.0.json";
import type { BlueprintDetail } from "@/lib/types";

type PatchSnapshot = { blueprints: BlueprintDetail[] };
const data = snapshot as PatchSnapshot;

export type CraftIngredient = {
  name: string;
  quantityLabel: string;
  scu: number | null;
};

export type CraftRecipe = {
  uuid: string;
  name: string;
  typeLabel: string | null;
  craftTimeLabel: string | null;
  ingredients: CraftIngredient[];
};

export function parseScu(label: string): number | null {
  const match = label.match(/([\d.]+)\s*SCU/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function listRecipes(query = ""): CraftRecipe[] {
  const needle = query.trim().toLowerCase();
  return data.blueprints
    .filter((blueprint) => !needle || blueprint.name.toLowerCase().includes(needle) || blueprint.ingredients.some((item) => item.name.toLowerCase().includes(needle)))
    .slice(0, 40)
    .map(toRecipe);
}

export function getRecipe(id: string): CraftRecipe | null {
  const blueprint = data.blueprints.find((entry) => entry.uuid === id);
  return blueprint ? toRecipe(blueprint) : null;
}

export function qualityEffect(qualities: number[]): {
  outputQuality: number | null;
  note: string;
} {
  const usable = qualities.filter((value) => Number.isFinite(value) && value > 0);
  if (usable.length === 0) {
    return {
      outputQuality: null,
      note: "Enter the quality of each material. Higher material quality raises the crafted item quality.",
    };
  }
  const outputQuality = Math.round(usable.reduce((sum, value) => sum + value, 0) / usable.length);
  return {
    outputQuality,
    note: `Average material quality ${outputQuality}. Crafted item quality follows that average. A low-quality ingredient pulls the result down.`,
  };
}

export function shoppingList(recipes: CraftRecipe[]): { name: string; scu: number }[] {
  const totals = new Map<string, number>();
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      if (ingredient.scu == null) continue;
      totals.set(ingredient.name, (totals.get(ingredient.name) ?? 0) + ingredient.scu);
    }
  }
  return [...totals.entries()]
    .map(([name, scu]) => ({ name, scu: Number(scu.toFixed(2)) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function toRecipe(blueprint: BlueprintDetail): CraftRecipe {
  return {
    uuid: blueprint.uuid,
    name: blueprint.name,
    typeLabel: blueprint.typeLabel,
    craftTimeLabel: blueprint.craftTimeLabel,
    ingredients: blueprint.ingredients.map((ingredient) => ({
      name: ingredient.name,
      quantityLabel: ingredient.quantityLabel,
      scu: parseScu(ingredient.quantityLabel),
    })),
  };
}
