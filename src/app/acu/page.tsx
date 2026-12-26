import { Schema } from "@once-ui-system/core";
import { shareMeta } from "@/lib/shareMeta";
import { about, acu, baseURL, chronicle, person } from "@/resources";
import { Universe } from "@/components/acu/Universe";

export async function generateMetadata() {
  const meta = shareMeta({
    title: acu.title,
    description: acu.description,
    baseURL: baseURL,
    path: acu.path,
  });
  // đang ẩn: chỉ ai có link mới vào (cùng với HIDDEN trong sitemap.ts)
  return { ...meta, robots: { index: false, follow: false } };
}

export default function AcuPage() {
  return (
    <>
      <Schema
        as="webPage"
        baseURL={baseURL}
        title={acu.title}
        description={acu.description}
        path={acu.path}
        image={`/api/og/generate?title=${encodeURIComponent(acu.title)}`}
        author={{
          name: person.name,
          url: `${baseURL}${about.path}`,
          image: `${baseURL}${person.avatar}`,
        }}
      />
      <Universe
        sections={acu.sections}
        wiki={acu.wiki}
        chronicle={{ href: chronicle.path, label: chronicle.label }}
      />
    </>
  );
}
