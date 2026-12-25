import type { Metadata } from 'next';
import { fontVars } from './fonts';
import './styles/base.css';
import './styles/site.css';
import './styles/last.css';
import { FlowerImage } from '@/components/FlowerImage';
import { Icon } from '@/components/Icon';
import { dictionaries } from '@/lib/i18n';

const { en, ar } = dictionaries;
export const metadata: Metadata = { title: `${en.notFound.title} | ${en.brand}`, icons: { icon: '/icon.svg' }, robots: { index: false } };

/** Shown for every address that does not exist, in both languages: the address does not tell which one the visitor reads. */
export default function NotFound() {
  return (
    <html lang="en" className={fontVars}>
      <body>
        <main className="lost">
          <a className="brand" href="/"><Icon name="logo" size={26} /><span>{en.brand}</span></a>
          <div className="lost-in">
            <section><h1>{en.notFound.title}</h1><p>{en.notFound.text}</p><a className="btn btn-ivory" href="/en/">{en.notFound.cta}</a></section>
            <section lang="ar" dir="rtl"><h2>{ar.notFound.title}</h2><p>{ar.notFound.text}</p><a className="btn btn-ivory" href="/ar/">{ar.notFound.cta}</a></section>
          </div>
          <FlowerImage flower="peony" color="burgundy" large sizes="(max-width: 760px) 96vw, 46vw" className="lost-flower" />
        </main>
      </body>
    </html>
  );
}
