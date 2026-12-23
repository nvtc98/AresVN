import { Meta, Schema } from "@once-ui-system/core";
import { about, baseURL, chronicle, person } from "@/resources";
import { getActivePlayers } from "@/data/players";
import { Film } from "@/components/chronicle/Film";

export async function generateMetadata() {
  return Meta.generate({
    title: chronicle.title,
    description: chronicle.description,
    baseURL: baseURL,
    image: `/api/og/generate?title=${encodeURIComponent(chronicle.title)}`,
    path: chronicle.path,
  });
}

export default function ChroniclePage() {
  return (
    <>
      <Schema
        as="webPage"
        baseURL={baseURL}
        title={chronicle.title}
        description={chronicle.description}
        path={chronicle.path}
        image={`/api/og/generate?title=${encodeURIComponent(chronicle.title)}`}
        author={{
          name: person.name,
          url: `${baseURL}${about.path}`,
          image: `${baseURL}${person.avatar}`,
        }}
      />
      <Film
        title={chronicle.label}
        items={about.timeline}
        cast={getActivePlayers().map((p) => ({ name: p.name, img: `/${p.img}` }))}
      />
    </>
  );
}
