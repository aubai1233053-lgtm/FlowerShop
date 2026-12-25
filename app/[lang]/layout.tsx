import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { fontVars } from '../fonts';
import '../styles/base.css';
import '../styles/site.css';
import '../styles/studio.css';
import '../styles/last.css';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { I18nProvider } from '@/components/I18n';
import { shop } from '@/lib/config';
import { dirOf, dictionaries, isLocale, LOCALES } from '@/lib/i18n';
import { shareCard } from '@/lib/page';

export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }));
export const viewport: Viewport = { themeColor: '#101012', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

type Props = { children: React.ReactNode; params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Omit<Props, 'children'>): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = dictionaries[lang];
  return {
    metadataBase: new URL(shop.siteUrl),
    title: { default: t.meta.title, template: `%s | ${t.brand}` },
    description: t.meta.description,
    icons: { icon: '/icon.svg' },
    openGraph: shareCard(lang, t.meta.title, t.meta.description),
    twitter: { card: 'summary_large_image' },
  };
}

export default async function LangLayout({ children, params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = dictionaries[lang];
  return (
    <html data-scroll-behavior="smooth" lang={lang} dir={dirOf(lang)} className={fontVars} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        <a className="skip" href="#main">{t.nav.skip}</a>
        <I18nProvider lang={lang} t={t}>
          <Header />
          <main id="main" tabIndex={-1}>{children}</main>
          <Footer />
        </I18nProvider>
      </body>
    </html>
  );
}
