import { Column, Schema } from "@once-ui-system/core";
import { shareMeta } from "@/lib/shareMeta";
import { baseURL, relationshipsPage, relationships, person } from "@/resources";
import { RelationshipsSection } from "@/components/RelationshipsSection";

export async function generateMetadata() {
  return shareMeta({
    title: relationshipsPage.title,
    description: relationshipsPage.description,
    baseURL: baseURL,
    path: relationshipsPage.path,
  });
}

export default function RelationshipsPage() {
  return (
    <Column fillWidth style={{ maxWidth: 1180 }}>
      <Schema
        as="webPage"
        baseURL={baseURL}
        title={relationshipsPage.title}
        description={relationshipsPage.description}
        path={relationshipsPage.path}
        image={`/api/og/generate?title=${encodeURIComponent(relationshipsPage.title)}`}
        author={{
          name: person.name,
          url: `${baseURL}${relationshipsPage.path}`,
          image: `${baseURL}${person.avatar}`,
        }}
      />
      <RelationshipsSection relationships={relationships} />
    </Column>
  );
}
