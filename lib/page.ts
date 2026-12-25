import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { dictionaries, isLocale, type Dict } from './i18n';
import type { Locale } from './types';

export type PageProps = { params: Promise<{ lang: string }> };

export async function getT(params: PageProps['params']): Promise<{ lang: Locale; t: Dict }> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return { lang, t: dictionaries[lang] };
}

/** What a messenger or social network shows for a link. Next replaces this block as a whole, so every page gives all of it. */
export const shareCard = (lang: Locale, title: string, description: string): Metadata['openGraph'] => ({ type: 'website', siteName: dictionaries[lang].brand, title, description, locale: lang, images: [{ url: '/img/og.jpg', width: 1200, height: 630 }] });

/** Title, description, canonical and hreflang for a page. `path` has no locale, e.g. "collection/". */
export async function pageMeta(params: PageProps['params'], path: string, pick?: (t: Dict) => { title: string; description?: string }, index = true): Promise<Metadata> {
  const { lang, t } = await getT(params); const m = pick?.(t); const description = m?.description ?? t.meta.description;
  return {
    ...(m ? { title: m.title, description } : {}),
    openGraph: shareCard(lang, m?.title ?? t.meta.title, description),
    alternates: { canonical: `/${lang}/${path}`, languages: { en: `/en/${path}`, ar: `/ar/${path}`, 'x-default': `/en/${path}` } },
    ...(index ? {} : { robots: { index: false } }),
  };
}
