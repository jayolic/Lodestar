/** RSI iframe documents can exist before `body` is attached. Reading `innerText` then throws and Next.js marks an Issue. */
export function hologramBodyText(doc: { body?: { innerText?: string } | null } | null | undefined): string {
  return doc?.body?.innerText ?? "";
}

export function hologramFrameFailed(bodyText: string, hasCanvas: boolean): boolean {
  return /AN ERROR OCCURRED/i.test(bodyText) && !hasCanvas;
}

export function hologramFrameCropped(bodyText: string, canvasWidth: number): boolean {
  return canvasWidth >= 80 && !/Technical specs|VIEW OFFERS|Ship Value/i.test(bodyText);
}
