import type { MetadataRoute } from 'next';
import { shop } from '@/lib/config';

export const dynamic = 'force-static';
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/' }, sitemap: `${shop.siteUrl}/sitemap.xml` }; }
