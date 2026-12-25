import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { getT, pageMeta, type PageProps } from '@/lib/page';

export const generateMetadata = ({ params }: PageProps) => pageMeta(params, 'story/', (t) => ({ title: t.meta.story, description: t.story.lead }));
export default async function Page({ params }: PageProps) {
  const { t, lang } = await getT(params);
  return (
    <article className="story">
      <header className="story-top"><img src="/img/story-rose.webp" width={1200} height={1500} alt={t.story.alt1} fetchPriority="high" /><div><h1>{t.story.title}</h1><p className="lead">{t.story.lead}</p></div></header>
      <Reveal as="section" className="story-body"><div>{t.story.paragraphs.map((p) => <p key={p}>{p}</p>)}</div><img src="/img/story-peony.webp" width={1100} height={1100} alt={t.story.alt2} loading="lazy" /></Reveal>
      <section className="story-values"><h2>{t.story.valuesTitle}</h2><dl>{t.story.values.map((v) => <div key={v.title}><dt>{v.title}</dt><dd>{v.text}</dd></div>)}</dl><Link className="btn" href={`/${lang}/create/`}>{t.story.cta}</Link></section>
    </article>
  );
}
