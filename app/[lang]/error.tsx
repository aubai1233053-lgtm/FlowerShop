'use client';
import { useT } from '@/components/I18n';

/** Shown when a part of the site did not arrive, usually on a poor connection. The bouquet lies in the browser's storage, so a fresh start loses nothing. */
export default function Broken() {
  const { t } = useT();
  return <div className="reveal-room reveal-empty"><h1>{t.broken.title}</h1><p>{t.broken.text}</p><button type="button" className="btn" onClick={() => location.reload()}>{t.studio.retry}</button></div>;
}
