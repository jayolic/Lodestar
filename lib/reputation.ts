export function reputationRequirement(
  standing: string | null | undefined,
  faction: string | null | undefined,
): { rank: string; faction: string } | null {
  const rank = standing?.trim() ?? "";
  const group = faction?.trim() ?? "";
  if (!rank || !group) return null;
  return { rank, faction: group };
}
