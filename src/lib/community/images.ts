import sharp from "sharp";
import { CommunityError } from "./errors";
import type { ReadyImage } from "./store";
import { LIMITS } from "./types";

const FORMATS = ["jpeg", "png", "webp"];

/** Giải mã rồi nén lại từ đầu: file giả dạng hình bị loại, và thông tin kèm theo (GPS...) không còn. */
export async function processImage(input: Buffer): Promise<ReadyImage> {
  try {
    const img = sharp(input, { limitInputPixels: 40_000_000 });
    const { format } = await img.metadata();
    if (!format || !FORMATS.includes(format)) throw new Error(`định dạng ${format}`);
    const { data, info } = await img
      .rotate() // xoay theo EXIF trước khi EXIF bị bỏ
      .resize(LIMITS.imageEdge, LIMITS.imageEdge, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
  } catch {
    throw new CommunityError(400, "Có hình không đọc được. Thử hình JPG, PNG hoặc WebP khác.");
  }
}
