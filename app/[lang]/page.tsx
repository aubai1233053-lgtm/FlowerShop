import Link from 'next/link';
import type { Metadata } from 'next';
import { Featured } from '@/components/home/Featured';
import { Taste } from '@/components/home/Taste';
import { FlowerImage } from '@/components/FlowerImage';
import { Reveal } from '@/components/Reveal';
import { getT, pageMeta, type PageProps } from '@/lib/page';
import { shop } from '@/lib/config';

export const generateMetadata = ({ params }: PageProps): Promise<Metadata> => pageMeta(params, '');

export default async function Home({ params }: PageProps) {
  const { lang, t } = await getT(params);
  const ld = { '@context': 'https://schema.org', '@type': 'Florist', name: t.brand, url: `${shop.siteUrl}/${lang}/`, description: t.meta.description, image: `${shop.siteUrl}/img/og.jpg`, ...(shop.phone ? { telephone: shop.phone } : {}), ...(shop.address[lang] ? { address: shop.address[lang] } : {}) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <section className="hero">
        <picture className="hero-art"><source media="(max-width: 760px), (max-aspect-ratio: 1/1)" srcSet="/img/hero-tall.webp" width={1200} height={1800} /><img src="/img/hero.webp" width={2200} height={1300} alt={t.hero.alt} fetchPriority="high" /></picture>
        <div className="hero-copy">
          <h1>{t.hero.title}</h1>
          <p>{t.hero.text}</p>
          <div className="row"><Link className="btn" href={`/${lang}/create/`}>{t.hero.primary}</Link><Link className="text-link" href={`/${lang}/collection/`}>{t.hero.secondary}</Link></div>
        </div>
      </section>

      <Featured />

      <section className="art">
        <h2>{t.art.title}</h2>
        <ol className="art-steps">
          {t.art.steps.map((s, i) => (
            <Reveal as="li" key={s.title}><div className={`art-pic art-pic-${i + 1}`}><img src={`/img/step-${i + 1}${i === 2 && lang === 'ar' ? '-ar' : ''}.webp`} width={900} height={1125} alt="" loading="lazy" decoding="async" /></div><span className="art-n" aria-hidden="true">{i + 1}</span><h3>{s.title}</h3><p>{s.text}</p></Reveal>
          ))}
        </ol>
      </section>

      <Taste />

      <section className="closing">
        <Reveal className="closing-in"><h2>{t.closing.title}</h2><Link className="btn btn-ivory" href={`/${lang}/create/`}>{t.closing.cta}</Link></Reveal>
        <FlowerImage flower="peony" color="burgundy" large sizes="(max-width: 760px) 90vw, 46vw" className="closing-flower" />
      </section>
    </>
  );
}
