import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { home, person } from "@/resources";
import { OG_SIZE } from "@/lib/shareMeta";

export const runtime = "nodejs";

/** Montserrat chỉ gồm các chữ cần vẽ. Lỗi mạng thì trả null: ảnh vẫn ra, chỉ khác font. */
async function loadFont(text: string) {
  try {
    const signal = AbortSignal.timeout(3000);
    const css = await (
      await fetch(
        `https://fonts.googleapis.com/css2?family=Montserrat:wght@700&text=${encodeURIComponent(text)}`,
        { signal },
      )
    ).text();
    const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!src) return null;
    const res = await fetch(src, { signal });
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** Ảnh xem trước khi chia sẻ link (Facebook, Discord...). */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("title") ?? "";
  // Tên đội đã có ở dòng dưới nên bỏ đuôi "– AresVN"
  const title = raw.replace(/\s*–\s*AresVN$/, "").trim().slice(0, 80) || person.name;
  const tagline = title === person.name ? home.description.replace(/^AresVN - /, "") : person.name;

  const [background, font] = await Promise.all([
    readFile(path.join(process.cwd(), "public/images/og/background.jpg")),
    loadFont(title + tagline),
  ]);

  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#000" }}>
      <img
        src={`data:image/jpeg;base64,${background.toString("base64")}`}
        width={OG_SIZE.width}
        height={OG_SIZE.height}
        style={{ position: "absolute", top: 0, left: 0 }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          width: 660,
          height: "100%",
          paddingLeft: 72,
          color: "white",
        }}
      >
        <div style={{ display: "flex", fontSize: title.length > 30 ? 48 : 80, lineHeight: 1.25 }}>
          {title}
        </div>
        <div style={{ display: "flex", marginTop: 24, fontSize: 32, color: "#7fd4ff" }}>
          {tagline}
        </div>
      </div>
    </div>,
    {
      ...OG_SIZE,
      ...(font
        ? { fonts: [{ name: "Montserrat", data: font, weight: 700 as const, style: "normal" as const }] }
        : { headers: { "cache-control": "public, max-age=60" } }),
    },
  );
}
