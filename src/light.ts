// Is a photo bright enough? Averages the brightness (0-255) of the middle of the picture,
// where the face is. Photos below DARK are asked to be taken again in better light.
export const DARK = 85;
export const GOOD = 110;

export function brightness(src: CanvasImageSource, w: number, h: number): number {
  const n = 48;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const s = Math.min(w, h) * 0.7;
  ctx.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, n, n);
  const d = ctx.getImageData(0, 0, n, n).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  return sum / (n * n);
}

export async function brightnessOfUrl(url: string): Promise<number> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return brightness(img, img.naturalWidth, img.naturalHeight);
}
