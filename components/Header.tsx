'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useT } from './I18n';
import { Icon } from './Icon';

export function Header() {
  const { t, lang } = useT();
  const path = usePathname();
  const rest = path.replace(/^\/(en|ar)\/?/, '');
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const other = lang === 'en' ? 'ar' : 'en';

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    const d = dialog.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);

  const links = [['', t.nav.home], ['collection/', t.nav.collection], ['create/', t.nav.create], ['story/', t.nav.story], ['contact/', t.nav.contact]] as const;
  const at = (p: string) => (p === '' ? rest === '' : rest.startsWith(p.slice(0, -1)));
  const nav = links.map(([p, label]) => (
    <Link key={p} href={`/${lang}/${p}`} aria-current={at(p) ? 'page' : undefined} onClick={() => setOpen(false)}>{label}</Link>
  ));
  const language = (
    <a className="lang" href={`/${other}/${rest}`} hrefLang={other} lang={other} aria-label={t.nav.languageLabel}
      onClick={() => { try { localStorage.setItem('efs-lang', other); } catch { /* storage blocked */ } }}>{t.nav.language}</a>
  );

  // The studio is a full-screen workspace with its own bar.
  if (rest.startsWith('create')) return null;
  const overDark = rest === '' || rest.startsWith('creation');
  return (
    <header className="header" data-dark={overDark || undefined} data-solid={solid || undefined}>
      <Link className="brand" href={`/${lang}/`}><Icon name="logo" size={26} />{t.brand}</Link>
      <nav className="header-nav" aria-label={t.nav.main}>{nav}</nav>
      <div className="header-end">
        {language}
        <button className="menu-btn" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t.nav.menu}><Icon name="menu" /></button>
      </div>
      <dialog ref={dialog} className="menu" aria-label={t.nav.menu} onClose={() => setOpen(false)}>
        <div className="menu-top"><span className="brand"><Icon name="logo" size={26} />{t.brand}</span>
          <button className="menu-btn" type="button" onClick={() => setOpen(false)} aria-label={t.nav.close}><Icon name="close" /></button></div>
        <nav aria-label={t.nav.menu}>{nav}</nav>
        {language}
      </dialog>
    </header>
  );
}
