// Reading pictures for the Word export: the bytes out of a data: URL and the
// size out of the image's own header (Word needs both).

export type ImageType = "png" | "jpeg" | "gif";

export interface ImageData {
  type: ImageType;
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** The bytes of a base64 data: URL, or null. */
export function dataUrlBytes(src: string): Uint8Array | null {
  const m = /^data:[^,]*;base64,/i.exec(src.slice(0, 200));
  if (!m) return null;
  try {
    return Uint8Array.from(atob(src.slice(m[0].length)), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Type and pixel size of a PNG, JPEG or GIF; null for anything else. */
export function readImage(bytes: Uint8Array): ImageData | null {
  const be = (i: number, n: number) => bytes.slice(i, i + n).reduce((v, b) => v * 256 + b, 0);
  const made = (type: ImageType, width: number, height: number) => (width > 0 && height > 0 ? { type, bytes, width, height } : null);
  if (bytes.length > 24 && be(0, 4) === 0x89504e47) return made("png", be(16, 4), be(20, 4));
  if (bytes.length > 10 && be(0, 3) === 0x474946) return made("gif", bytes[6] + bytes[7] * 256, bytes[8] + bytes[9] * 256);
  if (bytes.length > 4 && be(0, 2) === 0xffd8) {
    // Walk the segments to the "start of frame", which holds the size.
    for (let i = 2; i + 9 < bytes.length; ) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1];
      if (marker === 0xff) i++;
      else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return made("jpeg", be(i + 7, 2), be(i + 5, 2));
      else i += 2 + be(i + 2, 2);
    }
  }
  return null;
}
