import { readFileSync } from "node:fs";
import path from "node:path";
import { interpretReleaseResponse, LATEST_RELEASE_URL, type LatestRelease } from "@/lib/update";

function currentVersion(): string {
  const raw = readFileSync(path.join(process.cwd(), "package.json"), "utf8");
  return (JSON.parse(raw) as { version: string }).version;
}

export async function GET() {
  const version = currentVersion();
  try {
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "Lodestar",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    const body = response.ok ? ((await response.json()) as LatestRelease) : null;
    return Response.json(interpretReleaseResponse(version, response.status, body));
  } catch {
    return Response.json(interpretReleaseResponse(version, 0, null));
  }
}
