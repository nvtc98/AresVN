import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Community } from "@/components/community/Community";
import { postProps, publicPost, siteUrl } from "@/lib/community/page";
import { ogImage } from "@/lib/shareMeta";
import { community } from "@/resources";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await publicPost((await params).id);
  if (!p) return { title: community.title, robots: { index: false } };
  const title = `${p.author.player ?? p.author.name} nói với tất cả`;
  const description = p.text.slice(0, 160) || community.description;
  const images = [p.images[0]?.url ?? ogImage(p.text.slice(0, 60) || title)];
  return {
    metadataBase: new URL(siteUrl()),
    title: `${title} – AresVN`,
    description,
    alternates: { canonical: `${community.path}/${p.id}` },
    openGraph: { title, description, url: `${community.path}/${p.id}`, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function PostPage({ params }: Props) {
  const props = await postProps((await params).id);
  if (!props) notFound();
  return <Community {...props} />;
}
