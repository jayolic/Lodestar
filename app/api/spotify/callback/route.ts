import { spotifyCallbackResponse } from "@/lib/spotify-callback";

export async function GET(request: Request) {
  return spotifyCallbackResponse(request);
}
