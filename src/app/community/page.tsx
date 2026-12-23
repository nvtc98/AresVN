import type { Metadata } from "next";
import { Community } from "@/components/community/Community";
import { feedProps, siteUrl } from "@/lib/community/page";
import { ogImage } from "@/lib/shareMeta";
import { community } from "@/resources";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const images = [ogImage(community.title)];
  return {
    metadataBase: new URL(siteUrl()),
    title: community.title,
    description: community.description,
    alternates: { canonical: community.path },
    openGraph: { title: community.title, description: community.description, url: community.path, images },
    twitter: { card: "summary_large_image", title: community.title, description: community.description, images },
  };
}

export default async function CommunityPage() {
  const props = await feedProps();
  if (!props) return <h1 style={{ padding: "128px 0" }}>Trang cộng đồng chưa mở</h1>;
  return <Community {...props} />;
}
