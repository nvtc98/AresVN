import type { Metadata } from "next";
import { Meta } from "@once-ui-system/core";

export const OG_SIZE = { width: 1200, height: 630 };

/** Ảnh xem trước tự tạo. Có sẵn kích thước để Facebook hiện ảnh ngay lần chia sẻ đầu. */
export const ogImage = (title: string) => ({
  url: `/api/og/generate?title=${encodeURIComponent(title)}`,
  ...OG_SIZE,
  alt: title,
});

/** Meta.generate của Once UI, dùng ảnh tự tạo từ tiêu đề. */
export function shareMeta(options: Omit<Parameters<typeof Meta.generate>[0], "image">): Metadata {
  const meta = Meta.generate(options);
  const images = [ogImage(options.title)];
  return {
    ...meta,
    openGraph: { ...meta.openGraph, siteName: "AresVN", locale: "vi_VN", images },
    twitter: { ...meta.twitter, images },
  };
}
