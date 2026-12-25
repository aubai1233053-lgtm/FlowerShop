'use client';
import { ar } from '@/lib/i18n/ar';
import { en } from '@/lib/i18n/en';

/** The last safety net, when even the frame of the page is missing. It speaks both languages and needs no style sheet. */
export default function GlobalError() {
  const box = { maxWidth: '26rem' } as const;
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', boxSizing: 'border-box', padding: 'max(12vh, 40px) 24px', display: 'grid', alignContent: 'start', justifyItems: 'center', gap: 44, background: '#4A101D', color: '#F4ECE8', font: '400 1.05rem/1.6 Georgia, "Traditional Arabic", serif' }}>
        <title>{en.brand}</title>
        {[en, ar].map((t, i) => (
          <section key={t.nav.home} lang={i ? 'ar' : 'en'} dir={i ? 'rtl' : 'ltr'} style={box}>
            <h1 style={{ margin: 0, fontWeight: 400, fontSize: '2.2rem', lineHeight: 1.15 }}>{t.broken.title}</h1><p>{t.broken.text}</p>
            <button type="button" onClick={() => location.reload()} style={{ minHeight: 48, padding: '10px 26px', border: 0, borderRadius: 2, background: '#F4ECE8', color: '#4A101D', font: 'inherit', cursor: 'pointer' }}>{t.studio.retry}</button>
          </section>
        ))}
      </body>
    </html>
  );
}
