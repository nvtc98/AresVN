import { LIMITS } from "@/lib/community/types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api/community/${path}`, {
      method,
      ...(body instanceof FormData
        ? { body }
        : body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    });
  } catch {
    throw new ApiError(0, "Mất kết nối. Kiểm tra mạng rồi thử lại.");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, j.error ?? "Có lỗi. Thử lại sau.");
  return j;
}

/** Thu nhỏ trước khi gửi: Vercel chỉ nhận tối đa 4.5 MB mỗi yêu cầu, nên mỗi hình giữ dưới 1 MB. */
export async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bmp) throw new Error(`Không đọc được "${file.name}". Thử hình JPG hoặc PNG.`);
  const scale = Math.min(1, LIMITS.imageEdge / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  const g = c.getContext("2d")!;
  g.fillStyle = "#05070c"; // JPEG không có nền trong suốt
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  for (const q of [0.85, 0.7, 0.5, 0.3]) {
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", q));
    if (b && b.size < 1024 * 1024) return b;
  }
  throw new Error(`"${file.name}" nặng quá.`);
}

const short = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric", year: "numeric" });

export function ago(at: number): string {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return "vừa xong";
  if (m < 60) return `${m} phút trước`;
  if (m < 1440) return `${Math.floor(m / 60)} giờ trước`;
  if (m < 10080) return `${Math.floor(m / 1440)} ngày trước`;
  return short.format(at);
}
