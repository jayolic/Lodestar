"use client";

import { useState } from "react";
import { SpotifyWidget } from "@/components/spotify-widget";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useLocale } from "@/components/locale-provider";
import {
  LANGUAGES,
  TEXT_SIZES,
  UI_COLORS,
  type AppSettings,
  type Language,
  type TextSize,
  type UiColor,
} from "@/lib/settings";
import type { LogStatus } from "@/lib/types";

const COLOR_KEYS: Record<UiColor, "colorCyan" | "colorAmber" | "colorGreen" | "colorViolet"> = {
  cyan: "colorCyan",
  amber: "colorAmber",
  green: "colorGreen",
  violet: "colorViolet",
};

const SIZE_KEYS: Record<TextSize, "textSmall" | "textDefault" | "textLarge"> = {
  small: "textSmall",
  default: "textDefault",
  large: "textLarge",
};

export function SettingsPanel({
  settings,
  logStatus,
  onChange,
  onOpenLog,
  onWatchFolder,
  onLoadSample,
}: {
  settings: AppSettings;
  logStatus: LogStatus;
  onChange: (next: AppSettings) => void;
  onOpenLog: () => void;
  onWatchFolder: () => void;
  onLoadSample: () => void;
}) {
  const { t } = useLocale();
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);

  async function checkUpdate() {
    setUpdateBusy(true);
    try {
      const desktop = window.lodestar?.checkUpdate;
      const result = desktop
        ? await desktop()
        : ((await fetch("/api/update").then((response) => response.json())) as {
            message: string;
            canInstall: boolean;
            httpStatus: number;
            checkedUrl: string;
            currentVersion: string;
            latestVersion: string | null;
            updateAvailable: boolean;
          });
      setCanInstall(Boolean(result.canInstall));
      if (result.httpStatus === 404 || result.httpStatus === 401 || result.httpStatus === 403) setUpdateMessage(t("updatePrivate"));
      else if (result.updateAvailable) setUpdateMessage(t("updateAvailable"));
      else if (result.latestVersion) setUpdateMessage(t("updateLatest"));
      else setUpdateMessage(result.message || t("updateFailed"));
    } catch {
      setCanInstall(false);
      setUpdateMessage(t("updateFailed"));
    } finally {
      setUpdateBusy(false);
    }
  }

  return (
    <section className="mt-4 space-y-4">
      <div>
        <h2 className="text-sm font-medium">{t("settingsTitle")}</h2>
        <p className="mt-1 text-xs leading-5 text-cyan-50/60">{t("readGameLogHelp")}</p>
      </div>

      <label className="flex items-center justify-between gap-3 rounded-lg border border-cyan-200/15 px-3 py-2 text-sm">
        <span>{t("readGameLog")}</span>
        <Switch
          checked={settings.readGameLog}
          onCheckedChange={(checked) => onChange({ ...settings, readGameLog: checked })}
          aria-label={t("readGameLog")}
        />
      </label>

      <div className="rounded-lg border border-cyan-200/15 p-3">
        <p className="text-sm">{logStatus.label}</p>
        {logStatus.detail ? <p className="mt-1 break-words text-xs text-cyan-50/60">{logStatus.detail}</p> : null}
      </div>

      <div>
        <p className="text-xs text-cyan-50/70">{t("uiColor")}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {UI_COLORS.map((color) => (
            <Button
              key={color}
              size="sm"
              variant={settings.color === color ? "default" : "outline"}
              onClick={() => onChange({ ...settings, color })}
            >
              {t(COLOR_KEYS[color])}
            </Button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs text-cyan-50/70">{t("textSize")}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {TEXT_SIZES.map((textSize) => (
            <Button
              key={textSize}
              size="sm"
              variant={settings.textSize === textSize ? "default" : "outline"}
              onClick={() => onChange({ ...settings, textSize })}
            >
              {t(SIZE_KEYS[textSize])}
            </Button>
          ))}
        </div>
        <p className="mt-1 text-xs leading-5 text-cyan-50/55">{t("textSizeHelp")}</p>
      </div>

      <div>
        <p className="text-xs text-cyan-50/70">{t("language")}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {LANGUAGES.map((language) => (
            <Button
              key={language.id}
              size="sm"
              variant={settings.language === language.id ? "default" : "outline"}
              onClick={() => onChange({ ...settings, language: language.id as Language })}
            >
              {language.label}
            </Button>
          ))}
        </div>
      </div>

      <p className="text-xs leading-5 text-cyan-50/55">{t("logHelp")}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={onWatchFolder} disabled={!settings.readGameLog}>
          {t("watchFolder")}
        </Button>
        <Button size="sm" variant="outline" onClick={onOpenLog} disabled={!settings.readGameLog}>
          {t("openLog")}
        </Button>
        <Button size="sm" variant="outline" onClick={onLoadSample}>
          {t("loadSample")}
        </Button>
      </div>
      {logStatus.mode === "sample" ? <p className="text-xs text-amber-100">{t("sampleNote")}</p> : null}

      <div className="rounded-lg border border-cyan-200/15 p-3">
        <p className="text-sm">{t("spotifyTitle")}</p>
        <div className="mt-2">
          <SpotifyWidget />
        </div>
      </div>

      <div className="rounded-lg border border-cyan-200/15 p-3">
        <p className="text-sm">{t("updateTitle")}</p>
        <p className="mt-1 text-xs leading-5 text-cyan-50/60">{t("updateHelp")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={updateBusy} onClick={() => void checkUpdate()}>
            {updateBusy ? t("updateChecking") : t("checkUpdate")}
          </Button>
          <Button
            size="sm"
            disabled={!canInstall || updateBusy}
            onClick={() => {
              void window.lodestar?.installUpdate?.().then((result) => {
                if (result?.message) setUpdateMessage(result.message);
              });
            }}
          >
            {t("installUpdate")}
          </Button>
        </div>
        {updateMessage ? <p className="mt-2 text-xs leading-5 text-cyan-50/75">{updateMessage}</p> : null}
      </div>
    </section>
  );
}
