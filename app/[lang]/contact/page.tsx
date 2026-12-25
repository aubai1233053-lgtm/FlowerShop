import Link from 'next/link';
import { FlowerImage } from '@/components/FlowerImage';
import { shop } from '@/lib/config';
import { getT, pageMeta, type PageProps } from '@/lib/page';

export const generateMetadata = ({ params }: PageProps) => pageMeta(params, 'contact/', (t) => ({ title: t.meta.contact, description: t.contact.text }));
export default async function Page({ params }: PageProps) {
  const { t, lang } = await getT(params); const c = t.contact; const soon = <span className="soon">{c.soon}</span>;
  const out = (href: string, label: string, ltr = false) => <a className="text-link" href={href} target="_blank" rel="noopener noreferrer" dir={ltr ? 'ltr' : undefined}>{label}</a>;
  const rows: [string, React.ReactNode][] = [
    [c.whatsapp, shop.whatsapp ? out(`https://wa.me/${shop.whatsapp}?text=${encodeURIComponent(c.greeting)}`, c.message) : soon],
    [c.phone, shop.phone ? <a className="text-link" href={`tel:${shop.phone.replace(/[^\d+]/g, '')}`} dir="ltr">{shop.phone}</a> : soon],
    [c.instagram, shop.instagram ? out(shop.instagram, shop.instagram.replace(/^https?:\/\/(www\.)?/, ''), true) : soon],
    [c.facebook, shop.facebook ? out(shop.facebook, shop.facebook.replace(/^https?:\/\/(www\.)?/, ''), true) : soon],
    [c.address, shop.address[lang] ? <>{shop.address[lang]} {shop.mapsUrl && out(shop.mapsUrl, c.visit)}</> : soon],
    [c.hours, shop.hours[lang] || soon],
  ];
  return (
    <div className="contact"><div className="wrap contact-in">
      <header className="page-head"><h1>{c.title}</h1><p>{c.text}</p></header>
      <dl className="contact-list">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <aside className="contact-design"><FlowerImage flower="anemone" color="white" large sizes="260px" /><div><h2>{c.design}</h2><p>{c.designText}</p><Link className="btn" href={`/${lang}/create/`}>{t.nav.create}</Link></div></aside>
    </div></div>
  );
}
