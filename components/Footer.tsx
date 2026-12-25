'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { shop } from '@/lib/config';
import { useT } from './I18n';
import { Icon } from './Icon';

export function Footer() {
  const { t, lang } = useT(); const path = usePathname();
  if (/^\/(en|ar)\/create(\/|$)/.test(path)) return null;
  const social = [[t.contact.instagram, shop.instagram], [t.contact.facebook, shop.facebook]] as const;
  return (
    <footer className="footer">
      <div className="footer-in">
        <div className="footer-brand"><span className="brand"><Icon name="logo" size={34} />{t.brand}</span><p>{t.footer.line}</p></div>
        <nav aria-label={t.footer.explore}><h2>{t.footer.explore}</h2>
          <Link href={`/${lang}/collection/`}>{t.nav.collection}</Link><Link href={`/${lang}/create/`}>{t.nav.create}</Link><Link href={`/${lang}/story/`}>{t.nav.story}</Link><Link href={`/${lang}/contact/`}>{t.nav.contact}</Link></nav>
        <div><h2>{t.footer.follow}</h2>
          {social.map(([n, u]) => (u ? <a key={n} href={u} rel="noopener noreferrer" target="_blank">{n}</a> : <p key={n}>{n}<small>{t.contact.soon}</small></p>))}</div>
        <div><h2>{t.footer.reach}</h2>
          <p>{t.contact.whatsapp}{shop.whatsapp ? <a href={`https://wa.me/${shop.whatsapp}`} dir="ltr">+{shop.whatsapp}</a> : <small>{t.contact.soon}</small>}</p>
          <p>{t.contact.phone}{shop.phone ? <a href={`tel:${shop.phone}`} dir="ltr">{shop.phone}</a> : <small>{t.contact.soon}</small>}</p>
          <p>{t.contact.address}<small>{shop.address[lang] || t.contact.soon}</small></p></div>
      </div>
      <div className="footer-end"><p>© {new Date().getFullYear()} {t.brand}. {t.footer.rights}</p><Link href={`/${lang}/credits/`}>{t.footer.credits}</Link></div>
    </footer>
  );
}
