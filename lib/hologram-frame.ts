/** RSI iframe documents can exist before `body` is attached. Reading `innerText` then throws and Next.js marks an Issue. */
export function hologramBodyText(doc: { body?: { innerText?: string } | null } | null | undefined): string {
  return doc?.body?.innerText ?? "";
}

export function hologramFrameFailed(bodyText: string, hasCanvas: boolean): boolean {
  return /AN ERROR OCCURRED/i.test(bodyText) && !hasCanvas;
}

export function hologramFrameCropped(bodyText: string, canvasWidth: number): boolean {
  return canvasWidth >= 80 && bodyText.trim() === "";
}

export type HoloRect = { x: number; y: number; w: number; h: number };

export function hologramHostHeight(hostWidth: number): number {
  return Math.max(520, Math.round(Math.max(hostWidth, 280) * 0.92));
}

export function hologramViewTransform(opts: {
  hostW: number;
  hostH: number;
  focus: HoloRect;
}): { scale: number; left: number; top: number } {
  const pad = 10;
  const availW = Math.max(1, opts.hostW - pad * 2);
  const availH = Math.max(1, opts.hostH - pad * 2);
  const focusW = Math.max(1, opts.focus.w);
  const focusH = Math.max(1, opts.focus.h);
  const scale = Math.min(availW / focusW, availH / focusH);
  return {
    scale,
    left: pad + (availW - focusW * scale) / 2 - opts.focus.x * scale,
    top: pad + (availH - focusH * scale) / 2 - opts.focus.y * scale,
  };
}

export function hologramShipBounds(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): HoloRect | null {
  if (width < 8 || height < 8 || pixels.length < width * height * 4) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let hits = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = pixels[i] ?? 0;
      const g = pixels[i + 1] ?? 0;
      const b = pixels[i + 2] ?? 0;
      const a = pixels[i + 3] ?? 0;
      if (a < 18) continue;
      const bright = r + g + b;
      if (bright < 48 && a < 40) continue;
      if (bright < 36) continue;
      hits += 1;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (hits < 12 || maxX < minX || maxY < minY) return null;
  const padX = Math.max(8, Math.round((maxX - minX) * 0.08));
  const padY = Math.max(8, Math.round((maxY - minY) * 0.08));
  const x = Math.max(0, minX - padX);
  const y = Math.max(0, minY - padY);
  return {
    x,
    y,
    w: Math.min(width, maxX + padX + 1) - x,
    h: Math.min(height, maxY + padY + 1) - y,
  };
}

export function readHologramShipBounds(canvas: HTMLCanvasElement): HoloRect | null {
  const width = canvas.width;
  const height = canvas.height;
  if (width < 8 || height < 8) return null;
  try {
    const copy = document.createElement("canvas");
    copy.width = width;
    copy.height = height;
    const ctx = copy.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0);
    return hologramShipBounds(ctx.getImageData(0, 0, width, height).data, width, height);
  } catch {
    return null;
  }
}
