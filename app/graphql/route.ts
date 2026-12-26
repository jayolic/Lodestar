import { proxyRsiHologram } from "@/lib/rsi-holo";

export async function GET(request: Request) {
  return proxyRsiHologram(request);
}

export async function POST(request: Request) {
  return proxyRsiHologram(request);
}

export async function OPTIONS(request: Request) {
  return proxyRsiHologram(request);
}
