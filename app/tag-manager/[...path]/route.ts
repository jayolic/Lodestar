import { proxyRsiHologram } from "@/lib/rsi-holo";

export async function GET(request: Request) {
  return proxyRsiHologram(request);
}
