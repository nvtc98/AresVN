import sharp from "sharp";
import { expect, it } from "vitest";
import { processImage } from "./images";

const make = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#f43f5e" } });

it("thu về tối đa 1600px, WebP, bỏ EXIF và GPS", async () => {
  const src = await make(3000, 1500)
    .withExif({ IFD0: { Copyright: "nhà tôi" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "10/1 46/1 0/1" } })
    .jpeg().toBuffer();
  expect((await sharp(src).metadata()).exif).toBeTruthy();
  const out = await processImage(src);
  const m = await sharp(out.data).metadata();
  expect([out.w, out.h, m.format, m.exif]).toEqual([1600, 800, "webp", undefined]);
});

it("xoay đúng chiều theo EXIF và không phóng to hình nhỏ", async () => {
  const out = await processImage(await make(200, 100).withMetadata({ orientation: 6 }).jpeg().toBuffer());
  expect([out.w, out.h]).toEqual([100, 200]);
});

it("từ chối file giả dạng hình và SVG", async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>`;
  for (const bad of ["không phải hình", svg])
    await expect(processImage(Buffer.from(bad))).rejects.toMatchObject({ status: 400 });
});
