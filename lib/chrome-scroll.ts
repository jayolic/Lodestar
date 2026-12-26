/** Keep the Lodestar header and tab strip on screen after focus changes such as alt-tab. */
export function restoreChromeScroll(root: {
  scrollTo?: (x: number, y: number) => void;
  documentElement?: { scrollTop: number; scrollLeft: number } | null;
  body?: { scrollTop: number; scrollLeft: number } | null;
  scrollingElement?: { scrollTop: number; scrollLeft: number } | null;
}) {
  if (typeof root.scrollTo === "function") root.scrollTo.call(root, 0, 0);
  if (root.documentElement) {
    root.documentElement.scrollTop = 0;
    root.documentElement.scrollLeft = 0;
  }
  if (root.body) {
    root.body.scrollTop = 0;
    root.body.scrollLeft = 0;
  }
  if (root.scrollingElement) {
    root.scrollingElement.scrollTop = 0;
    root.scrollingElement.scrollLeft = 0;
  }
}

export function restoreWindowChrome(win: {
  scrollTo?: (x: number, y: number) => void;
  document?: {
    documentElement?: { scrollTop: number; scrollLeft: number } | null;
    body?: { scrollTop: number; scrollLeft: number } | null;
    scrollingElement?: { scrollTop: number; scrollLeft: number } | null;
  } | null;
}) {
  if (typeof win.scrollTo === "function") win.scrollTo.call(win, 0, 0);
  restoreChromeScroll({
    documentElement: win.document?.documentElement,
    body: win.document?.body,
    scrollingElement: win.document?.scrollingElement,
  });
}

export function chromeIsOffscreen(headerTop: number | null | undefined): boolean {
  return typeof headerTop === "number" && headerTop < -1;
}

/** Put a shifted header back in the layout after focus or Show tabs. */
export function restoreChromeBox(chrome: { style?: { transform?: string; marginTop?: string; top?: string } } | null | undefined) {
  if (!chrome?.style) return;
  chrome.style.transform = "";
  chrome.style.marginTop = "";
  chrome.style.top = "";
}
