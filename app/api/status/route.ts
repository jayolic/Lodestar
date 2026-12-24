import { getGameVersion, getPatchMeta } from "@/lib/patch";

export async function GET() {
  const version = getGameVersion();
  const meta = getPatchMeta();
  return Response.json({
    version,
    source: meta.source,
    dataBuild: meta.dataBuild,
    extractedAt: meta.extractedAt,
  });
}
