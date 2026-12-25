import type { MetadataRoute } from 'next';
import { shop } from '@/lib/config';

export const dynamic = 'force-static';
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', 'collection/', 'create/', 'story/', 'contact/'].flatMap((p) => (['en', 'ar'] as const).map((l) => ({ url: `${shop.siteUrl}/${l}/${p}`, alternates: { languages: { en: `${shop.siteUrl}/en/${p}`, ar: `${shop.siteUrl}/ar/${p}` } } })));
}
