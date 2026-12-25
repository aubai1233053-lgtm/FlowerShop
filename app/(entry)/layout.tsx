import type { Metadata } from 'next';
import { shop } from '@/lib/config';
import { en } from '@/lib/i18n/en';
import { shareCard } from '@/lib/page';

export const metadata: Metadata = {
  metadataBase: new URL(shop.siteUrl), title: en.meta.title, description: en.meta.description, icons: { icon: '/icon.svg' }, robots: { index: false, follow: true },
  openGraph: shareCard('en', en.meta.title, en.meta.description), twitter: { card: 'summary_large_image' },
};

export default function EntryLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body style={{ margin: 0, background: '#101012', color: '#F4ECE8', fontFamily: 'Georgia, serif' }}>{children}</body></html>;
}
