export type SpotifyAction = "play" | "pause" | "next" | "previous";

export type SpotifySnapshot = {
  connected: boolean;
  clientIdSet: boolean;
  clientId: string | null;
  redirectUri: string;
  title: string | null;
  artist: string | null;
  playing: boolean;
  error: string | null;
};
