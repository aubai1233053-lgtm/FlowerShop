/**
 * Everything the shop owner needs to change lives in this file.
 * Leave a value as an empty string until the real detail is known: the site then
 * shows a "to be announced" note instead of an invented address or number.
 */
export interface Shop {
  siteUrl: string; whatsapp: string; phone: string; instagram: string; facebook: string; mapsUrl: string;
  address: { en: string; ar: string }; hours: { en: string; ar: string };
}

export const shop: Shop = {
  /** Public address of the site, used for SEO tags. On Vercel the project's own address is taken when none is set. */
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://example.com'),

  /** International format, digits only, no "+" or spaces. */
  whatsapp: (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, ''),
  phone: '',
  instagram: '',
  facebook: '',
  mapsUrl: '',

  address: { en: '', ar: '' },
  hours: { en: '', ar: '' },
};

/** Prefix for bouquet references, e.g. EFS-2026-7K3QM4. */
export const BOUQUET_ID_PREFIX = 'EFS';

/** Upper limits that keep the studio smooth on phones. */
export const LIMITS = { flowers: 60, message: 180 } as const;
