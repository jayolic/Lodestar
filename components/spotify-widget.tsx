"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/components/locale-provider";
import type { SpotifyAction, SpotifySnapshot } from "@/lib/spotify-types";

const EMPTY: SpotifySnapshot = {
  connected: false,
  clientIdSet: false,
  clientId: null,
  redirectUri: "",
  title: null,
  artist: null,
  playing: false,
  error: null,
};

async function openLogin(url: string) {
  if (window.lodestar?.openExternal) {
    await window.lodestar.openExternal(url);
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export function SpotifyWidget() {
  const { t } = useLocale();
  const [snapshot, setSnapshot] = useState<SpotifySnapshot>(EMPTY);
  const [clientId, setClientId] = useState("");
  const [replacingClientId, setReplacingClientId] = useState(false);
  const clientIdReady = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/spotify");
    const payload = (await response.json()) as SpotifySnapshot & { error?: string };
    if (!response.ok) {
      setSnapshot({ ...EMPTY, error: payload.error ?? t("spotifyUnavailable") });
      return;
    }
    setSnapshot(payload);
    if (!clientIdReady.current) {
      if (payload.clientId) setClientId(payload.clientId);
      clientIdReady.current = true;
    }
  }, [t]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refresh();
    }, 2000);
    const kickoff = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(kickoff);
    };
  }, [refresh]);

  async function connect() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/spotify/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(replacingClientId ? { clientId: clientId.trim() } : {}),
      });
      const payload = (await response.json()) as { authorizeUrl?: string; error?: string };
      if (!response.ok || !payload.authorizeUrl) throw new Error(payload.error ?? t("spotifyLoginFailed"));
      await openLogin(payload.authorizeUrl);
      setMessage(t("spotifyLoginWaiting"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("spotifyLoginFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function control(action: SpotifyAction) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/spotify/control", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? t("spotifyControlFailed"));
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("spotifyControlFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    await fetch("/api/spotify/logout", { method: "POST" });
    setMessage(null);
    await refresh();
  }

  if (!snapshot.connected) {
    return (
      <div className="space-y-2">
        <p className="text-xs leading-5 text-cyan-50/70">{t("spotifyHelp")}</p>
        {replacingClientId ? (
          <>
            {snapshot.redirectUri ? (
              <p className="break-all text-[11px] leading-4 text-cyan-50/55">
                {t("spotifyRedirect", { uri: snapshot.redirectUri })}
              </p>
            ) : null}
            <Input
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              placeholder={t("spotifyClientId")}
              aria-label={t("spotifyClientId")}
              className="border-cyan-200/20 bg-white/5 text-sm"
            />
          </>
        ) : null}
        <Button
          size="sm"
          disabled={busy || (replacingClientId && clientId.trim().length === 0)}
          onClick={() => void connect()}
        >
          {t("spotifyConnect")}
        </Button>
        {replacingClientId ? null : (
          <Button size="xs" variant="ghost" onClick={() => setReplacingClientId(true)}>
            {t("spotifyDifferentId")}
          </Button>
        )}
        {message || snapshot.error ? <p className="text-xs text-amber-100">{message ?? snapshot.error}</p> : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{snapshot.title ?? t("spotifyNothing")}</p>
      {snapshot.artist ? <p className="text-xs text-cyan-50/65">{snapshot.artist}</p> : null}
      <div className="flex flex-wrap gap-1">
        <Button size="xs" variant="outline" disabled={busy} onClick={() => void control("previous")}>
          {t("spotifyPrevious")}
        </Button>
        <Button size="xs" variant="outline" disabled={busy} onClick={() => void control("play")}>
          {t("spotifyPlay")}
        </Button>
        <Button size="xs" variant="outline" disabled={busy} onClick={() => void control("pause")}>
          {t("spotifyPause")}
        </Button>
        <Button size="xs" variant="outline" disabled={busy} onClick={() => void control("next")}>
          {t("spotifyNext")}
        </Button>
        <Button size="xs" variant="ghost" disabled={busy} onClick={() => void disconnect()}>
          {t("spotifyDisconnect")}
        </Button>
      </div>
      {message || snapshot.error ? <p className="text-xs text-amber-100">{message ?? snapshot.error}</p> : null}
    </div>
  );
}
