import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { SpotifyAction, SpotifySnapshot } from "@/lib/spotify-types";

export type { SpotifyAction, SpotifySnapshot };

export const SPOTIFY_SCOPES = [
  "user-read-currently-playing",
  "user-read-playback-state",
  "user-modify-playback-state",
].join(" ");

export const SPOTIFY_CALLBACK_PORT = 43821;
export const SPOTIFY_DESKTOP_REDIRECT = `http://127.0.0.1:${SPOTIFY_CALLBACK_PORT}/spotify/callback`;

const CLIENT_ID = /^[A-Za-z0-9]{16,64}$/;
export const DEFAULT_SPOTIFY_CLIENT_ID = "c49bdda5cc054cdcb5daa7fb20d798cc";
const LOGIN_TTL_MS = 10 * 60 * 1000;

type Session = {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

type PendingLogin = {
  clientId: string;
  verifier: string;
  state: string;
  redirectUri: string;
  createdAt: number;
};

export function spotifyDataDir(): string {
  const configured = process.env.LODESTAR_DATA_DIR?.trim();
  return configured || path.join(os.homedir(), ".lodestar");
}

export function spotifyRedirectUri(request: Request): string {
  const configured = process.env.LODESTAR_SPOTIFY_REDIRECT?.trim();
  if (configured) return configured;
  const host = request.headers.get("host")?.trim() || "127.0.0.1:43147";
  return `http://${host}/api/spotify/callback`;
}

export function isSpotifyClientId(value: string): boolean {
  return CLIENT_ID.test(value);
}

export function codeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function createCodeVerifier(): string {
  return randomBytes(64).toString("base64url");
}

export function playbackCommand(action: SpotifyAction): { method: "PUT" | "POST"; path: string } {
  if (action === "play") return { method: "PUT", path: "play" };
  if (action === "pause") return { method: "PUT", path: "pause" };
  if (action === "next") return { method: "POST", path: "next" };
  return { method: "POST", path: "previous" };
}

function filePath(name: string): string {
  return path.join(spotifyDataDir(), name);
}

async function readJson<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(filePath(name), "utf8")) as T;
  } catch {
    return null;
  }
}

async function writeJson(name: string, value: unknown) {
  await mkdir(spotifyDataDir(), { recursive: true, mode: 0o700 });
  await writeFile(filePath(name), JSON.stringify(value), { mode: 0o600 });
}

async function removeFile(name: string) {
  try {
    await unlink(filePath(name));
  } catch {
    // Missing files are already gone.
  }
}

export async function readSpotifyClientId(): Promise<string> {
  const saved = await readJson<{ clientId?: string }>("spotify-client.json");
  const clientId = saved?.clientId?.trim() ?? "";
  return isSpotifyClientId(clientId) ? clientId : DEFAULT_SPOTIFY_CLIENT_ID;
}

export async function saveSpotifyClientId(clientId: string) {
  if (!isSpotifyClientId(clientId)) throw new Error("Enter the Client ID from the Spotify developer dashboard.");
  await writeJson("spotify-client.json", { clientId });
}

export async function beginSpotifyLogin(clientId: string, redirectUri: string): Promise<string> {
  if (clientId !== DEFAULT_SPOTIFY_CLIENT_ID) await saveSpotifyClientId(clientId);
  const verifier = createCodeVerifier();
  const state = randomBytes(24).toString("base64url");
  const pending: PendingLogin = {
    clientId,
    verifier,
    state,
    redirectUri,
    createdAt: Date.now(),
  };
  await writeJson("spotify-login.json", pending);
  const url = new URL("https://accounts.spotify.com/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", SPOTIFY_SCOPES);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("code_challenge", codeChallenge(verifier));
  return url.toString();
}

export async function finishSpotifyLogin(code: string, state: string): Promise<void> {
  const pending = await readJson<PendingLogin>("spotify-login.json");
  if (!pending || pending.state !== state || Date.now() - pending.createdAt > LOGIN_TTL_MS) {
    throw new Error("The Spotify login expired. Start the login again.");
  }
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: pending.redirectUri,
    client_id: pending.clientId,
    code_verifier: pending.verifier,
  });
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!response.ok || !payload.access_token || !payload.refresh_token) {
    throw new Error(payload.error_description || payload.error || "Spotify did not finish the login.");
  }
  await writeJson("spotify-session.json", {
    clientId: pending.clientId,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt: Date.now() + Math.max(30, payload.expires_in ?? 3600) * 1000,
  } satisfies Session);
  await removeFile("spotify-login.json");
}

export async function disconnectSpotify() {
  await removeFile("spotify-session.json");
  await removeFile("spotify-login.json");
}

async function readSession(): Promise<Session | null> {
  const session = await readJson<Session>("spotify-session.json");
  if (!session?.accessToken || !session.refreshToken || !session.clientId) return null;
  return session;
}

async function refreshSession(session: Session): Promise<Session> {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: session.refreshToken,
    client_id: session.clientId,
  });
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!response.ok || !payload.access_token) {
    await disconnectSpotify();
    throw new Error(payload.error_description || "Spotify login expired. Connect Spotify again.");
  }
  const next: Session = {
    clientId: session.clientId,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token || session.refreshToken,
    expiresAt: Date.now() + Math.max(30, payload.expires_in ?? 3600) * 1000,
  };
  await writeJson("spotify-session.json", next);
  return next;
}

async function accessToken(): Promise<string> {
  let session = await readSession();
  if (!session) throw new Error("Connect Spotify to see the current song.");
  if (session.expiresAt < Date.now() + 30_000) session = await refreshSession(session);
  return session.accessToken;
}

function artistName(item: Record<string, unknown> | null): string | null {
  if (!item) return null;
  if (Array.isArray(item.artists)) {
    const names = item.artists
      .map((artist) => (artist && typeof artist === "object" && "name" in artist ? String(artist.name) : ""))
      .filter(Boolean);
    if (names.length > 0) return names.join(", ");
  }
  const show = item.show;
  if (show && typeof show === "object" && "name" in show && typeof show.name === "string") return show.name;
  return null;
}

export async function spotifySnapshot(redirectUri: string): Promise<SpotifySnapshot> {
  const clientId = await readSpotifyClientId();
  const session = await readSession();
  const base: SpotifySnapshot = {
    connected: Boolean(session),
    clientIdSet: Boolean(clientId),
    clientId,
    redirectUri,
    title: null,
    artist: null,
    playing: false,
    error: null,
  };
  if (!session) return base;
  try {
    const token = await accessToken();
    const response = await fetch("https://api.spotify.com/v1/me/player/currently-playing?additional_types=track,episode", {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (response.status === 204) return base;
    if (response.status === 401) {
      await disconnectSpotify();
      return { ...base, connected: false, error: "Spotify login expired. Connect Spotify again." };
    }
    if (!response.ok) {
      return { ...base, error: response.status === 403 ? "This Spotify login cannot read playback." : "Spotify did not return the current song." };
    }
    const payload = (await response.json()) as {
      is_playing?: boolean;
      item?: Record<string, unknown> | null;
    };
    const title = payload.item && typeof payload.item.name === "string" ? payload.item.name : null;
    return {
      ...base,
      title,
      artist: artistName(payload.item ?? null),
      playing: payload.is_playing === true,
    };
  } catch (error) {
    return { ...base, error: error instanceof Error ? error.message : "Spotify did not return the current song." };
  }
}

export async function controlSpotify(action: SpotifyAction): Promise<void> {
  const token = await accessToken();
  const command = playbackCommand(action);
  const response = await fetch(`https://api.spotify.com/v1/me/player/${command.path}`, {
    method: command.method,
    headers: { authorization: `Bearer ${token}` },
  });
  if (response.status === 204 || response.ok) return;
  if (response.status === 404) throw new Error("Open Spotify on a device and start a song, then try again.");
  if (response.status === 403) throw new Error("Spotify playback control needs a Premium account and an active device.");
  throw new Error("Spotify did not change the song.");
}
