export const UPDATE_REPO = "jayolic/Lodestar";
export const LATEST_RELEASE_URL = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases`;

export type ReleaseAsset = {
  name: string;
  browser_download_url: string;
  size?: number;
};

export type LatestRelease = {
  tag_name?: string;
  html_url?: string;
  assets?: ReleaseAsset[];
};

export function normalizeVersion(value: string): string {
  return value.trim().replace(/^v/i, "");
}

export function compareVersions(left: string, right: string): number {
  const a = normalizeVersion(left).split(".").map((part) => Number.parseInt(part, 10) || 0);
  const b = normalizeVersion(right).split(".").map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const delta = (a[index] ?? 0) - (b[index] ?? 0);
    if (delta !== 0) return delta > 0 ? 1 : -1;
  }
  return 0;
}

export function windowsZip(release: LatestRelease): ReleaseAsset | null {
  const version = normalizeVersion(release.tag_name ?? "");
  const expected = `Lodestar-${version}-windows.zip`;
  return release.assets?.find((asset) => asset.name === expected) ?? null;
}

export type UpdateCheck = {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  canInstall: boolean;
  releaseUrl: string;
  assetUrl: string | null;
  assetName: string | null;
  checkedUrl: string;
  httpStatus: number;
  message: string;
};

export function interpretReleaseResponse(currentVersion: string, httpStatus: number, body: LatestRelease | null): UpdateCheck {
  const base = {
    currentVersion,
    latestVersion: null as string | null,
    updateAvailable: false,
    canInstall: false,
    releaseUrl: RELEASES_PAGE,
    assetUrl: null as string | null,
    assetName: null as string | null,
    checkedUrl: LATEST_RELEASE_URL,
    httpStatus,
  };
  if (httpStatus === 404 || httpStatus === 401 || httpStatus === 403) {
    return {
      ...base,
      message:
        "GitHub did not return the latest Lodestar release. A private repository hides that release unless the request is signed in. Lodestar does not store a GitHub token. After jayolic/Lodestar and its release are public, this check can read the release and install the Windows zip.",
    };
  }
  if (httpStatus < 200 || httpStatus >= 300 || !body?.tag_name) {
    return {
      ...base,
      message: `GitHub release check failed with status ${httpStatus}.`,
    };
  }
  const latestVersion = normalizeVersion(body.tag_name);
  const asset = windowsZip(body);
  const newer = compareVersions(latestVersion, currentVersion) > 0;
  return {
    ...base,
    latestVersion,
    updateAvailable: newer,
    canInstall: newer && Boolean(asset),
    releaseUrl: body.html_url || RELEASES_PAGE,
    assetUrl: asset?.browser_download_url ?? null,
    assetName: asset?.name ?? null,
    message: newer
      ? asset
        ? `Lodestar ${latestVersion} is available.`
        : `Lodestar ${latestVersion} is published, but the Windows zip is missing.`
      : `Lodestar ${currentVersion} is the latest release.`,
  };
}
