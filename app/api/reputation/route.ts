import { jsonError } from "@/lib/http";
import { reputationLadders } from "@/lib/ladders";

export async function GET() {
  try {
    return Response.json({ ladders: reputationLadders() });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Reputation data unavailable", 502);
  }
}
