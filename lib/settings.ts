export const SETTINGS_KEY = "lodestar.settings.v1";

export const LANGUAGES = [
  { id: "en", label: "English" },
  { id: "de", label: "Deutsch" },
  { id: "fr", label: "Français" },
  { id: "zh", label: "中文" },
  { id: "ja", label: "日本語" },
  { id: "es", label: "Español" },
  { id: "ru", label: "Русский" },
] as const;

export const UI_COLORS = ["cyan", "amber", "green", "violet"] as const;
export const TEXT_SIZES = ["small", "default", "large"] as const;

export type Language = (typeof LANGUAGES)[number]["id"];
export type UiColor = (typeof UI_COLORS)[number];
export type TextSize = (typeof TEXT_SIZES)[number];

export type AppSettings = {
  readGameLog: boolean;
  color: UiColor;
  textSize: TextSize;
  language: Language;
};

export const DEFAULT_SETTINGS: AppSettings = {
  readGameLog: true,
  color: "cyan",
  textSize: "default",
  language: "en",
};

export const TEXT_SCALE: Record<TextSize, number> = {
  small: 0.92,
  default: 1,
  large: 1.08,
};

export const TEXT_SCALE_MIN = 0.92;
export const TEXT_SCALE_MAX = 1.08;

export function clampTextScale(scale: number): number {
  if (!Number.isFinite(scale)) return TEXT_SCALE.default;
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, scale));
}

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language.id === value);
}

export function isUiColor(value: unknown): value is UiColor {
  return UI_COLORS.includes(value as UiColor);
}

export function isTextSize(value: unknown): value is TextSize {
  return TEXT_SIZES.includes(value as TextSize);
}

export function normalizeSettings(value: Partial<AppSettings> | null | undefined): AppSettings {
  return {
    readGameLog: value?.readGameLog !== false,
    color: isUiColor(value?.color) ? value.color : DEFAULT_SETTINGS.color,
    textSize: isTextSize(value?.textSize) ? value.textSize : DEFAULT_SETTINGS.textSize,
    language: isLanguage(value?.language) ? value.language : DEFAULT_SETTINGS.language,
  };
}

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw) as Partial<AppSettings>);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
  window.dispatchEvent(new Event("lodestar-settings"));
}

export function htmlLang(language: Language): string {
  if (language === "zh") return "zh-CN";
  return language;
}

export function applySettings(settings: AppSettings) {
  const next = normalizeSettings(settings);
  const root = document.documentElement;
  root.lang = htmlLang(next.language);
  root.dataset.uiColor = next.color;
  root.dataset.textSize = next.textSize;
  root.style.fontSize = `${clampTextScale(TEXT_SCALE[next.textSize]) * 100}%`;
}
