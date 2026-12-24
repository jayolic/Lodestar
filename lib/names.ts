export function normalizeName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/blueprint/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function displayTitle(title: string): string {
  return title
    .replace(/~mission\([^)]*\)/g, "…")
    .replace(/\[[^\]]+\]/g, "…")
    .replace(/\s+/g, " ")
    .trim();
}

export function titlesMatch(a: string, b: string): boolean {
  if (normalizeName(a) === normalizeName(b)) return true;
  return placeholderMatch(a, b) || placeholderMatch(b, a);
}

function placeholderMatch(pattern: string, value: string): boolean {
  if (!/~mission\(|\[[^\]]+\]/.test(pattern)) return false;
  const escaped = pattern
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/~mission\\\([^)]*\\\)/g, ".+")
    .replace(/\\\[[^\]]+\\\]/g, ".+");
  return new RegExp(`^${escaped}$`, "i").test(value.trim());
}
