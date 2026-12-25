const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export function cleanQuery(value: string | null, max = 80): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
}

export function cleanPage(value: string | null): number {
  const page = Number(value ?? "1");
  if (!Number.isInteger(page) || page < 1) return 1;
  return Math.min(page, 200);
}

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export function isBlueprintId(value: string): boolean {
  return UUID.test(value) || (value.length <= 80 && SLUG.test(value));
}

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}
