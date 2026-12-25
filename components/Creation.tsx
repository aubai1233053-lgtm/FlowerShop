'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useT } from './I18n';
import { Icon } from './Icon';
import { Dialog } from './Dialog';
import { backgroundHex } from '@/lib/catalog';
import { shop } from '@/lib/config';
import { canShareFiles, exportPng, exportSheet, fileFor, renderFinal, saveBlob, summary, whatsappMessage, whatsappUrl, type ExportBackground } from '@/lib/export';
import { free } from '@/lib/engine/images';
import { cardText, fill, ribbonText, wrapText } from '@/lib/i18n';
import { countFlowers, useStudio } from '@/lib/store';
import { BACKGROUNDS } from '@/lib/types';

export function Creation() {
  const { t, lang } = useT();
  const { design, hydrated } = useStudio();
  const [id, setId] = useState(''); const [clear, setClear] = useState(false); const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false); const [note, setNote] = useState(''); const [failed, setFailed] = useState(false); const [attempt, setAttempt] = useState(0);
  const [send, setSend] = useState(false); const [copied, setCopied] = useState<'' | 'ok' | 'no'>(''); const [share, setShare] = useState(false);
  const cache = useRef<{ key: string; blob: Blob } | null>(null); const text = useRef<HTMLTextAreaElement>(null);
  const empty = countFlowers(design) === 0; const bg: ExportBackground = clear ? 'transparent' : design.background;

  useEffect(() => { useStudio.getState().hydrate(); setShare(canShareFiles()); }, []);
  // Another tab may bring a newer bouquet: it gets a reference of its own.
  useEffect(() => { if (hydrated && !empty) setId(useStudio.getState().finish()); }, [hydrated, empty, design]);
  useEffect(() => { if (hydrated && !empty && new URLSearchParams(location.search).has('send')) setSend(true); }, [hydrated, empty]);
  useEffect(() => {
    if (!id) return;
    let on = true; let made = ''; setFailed(false);
    renderFinal(design, bg, id, t, 1440).then((c) => new Promise<Blob | null>((r) => c.toBlob((b) => { free(c); r(b); }, 'image/png'))).then((b) => { if (!b) throw new Error('empty'); if (on) { made = URL.createObjectURL(b); setUrl(made); } }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; if (made) setTimeout(() => URL.revokeObjectURL(made), 1500); };
  }, [design, bg, id, t, attempt]);

  if (!hydrated) return <div className="reveal-room"><p className="bouquet-note"><span className="bud" aria-hidden="true" />{t.studio.loading}</p></div>;
  if (empty) return <div className="reveal-room reveal-empty"><h1>{t.final.emptyTitle}</h1><p>{t.final.emptyText}</p><Link className="btn" href={`/${lang}/create/`}>{t.final.emptyCta}</Link></div>;

  const s = summary(t, design); const message = whatsappMessage(t, design, id);
  const png = async () => { const key = `${id}|${bg}|${lang}`; if (cache.current?.key !== key) cache.current = { key, blob: await exportPng(design, bg, id, t) }; return cache.current.blob; };
  const run = async (fn: () => Promise<string>) => { if (busy) return; setBusy(true); setNote(t.final.working); try { setNote(await fn()); } catch (e) { const { name, message: why } = e as Error; setNote(name === 'AbortError' ? '' : name === 'NotAllowedError' ? fill(t.studio.tapAgain, { name: t.final.shareImage }) : why.startsWith('Could not load') ? t.studio.loadError : t.final.failed); } finally { setBusy(false); } };
  const download = () => run(async () => { saveBlob(await png(), `${id}.png`); return t.final.saved; });
  const sheet = () => run(async () => { saveBlob(await exportSheet(design, id, t, lang), `${id}-details.png`); return t.final.saved; });
  const native = () => run(async () => { await navigator.share({ files: [fileFor(await png(), id)], title: t.brand, text: `${t.whatsapp.msg.id}: ${id}` }); return t.studio.shared; });
  const copy = async () => { try { await navigator.clipboard.writeText(message); setCopied('ok'); } catch { setCopied('no'); text.current?.select(); } };
  const rows = [[t.final.shape, t.shapes[design.shape].name], [t.final.wrapping, wrapText(t, design)], [t.final.ribbon, ribbonText(t, design)], [t.final.decorations, s.extras.join(t.format.list) || t.final.noDecor]] as const;

  return (
    <div className="reveal-room">
      <h1 className="reveal-title">{t.final.title}</h1>
      <figure className="frame" data-clear={clear || undefined}>
        <div className="frame-in">
          {url ? <img key={url} src={url} width={1440} height={1800} alt={t.final.image.replace('{list}', s.lines.join(t.format.list))} /> : <p className="bouquet-note">{failed ? <>{t.studio.loadError}<button type="button" className="text-btn" onClick={() => setAttempt((n) => n + 1)}>{t.studio.retry}</button></> : <><span className="bud" aria-hidden="true" />{t.final.working}</>}</p>}
        </div>
      </figure>
      <div className="reveal-side">
        <fieldset className="field"><legend>{t.final.background}<span>{clear ? t.final.transparent : t.backgrounds[design.background]}</span></legend>
          <div className="swatches">
            {BACKGROUNDS.map((b) => <label key={b} className="swatch" title={t.backgrounds[b]}><input type="radio" name="bg" checked={!clear && design.background === b} aria-label={t.backgrounds[b]} onChange={() => { setClear(false); useStudio.getState().live((d) => ({ ...d, background: b })); }} /><span style={{ background: `radial-gradient(circle at 35% 30%, ${backgroundHex[b][0]}, ${backgroundHex[b][1]})` }} /></label>)}
            <label className="swatch" title={t.final.transparent}><input type="radio" name="bg" checked={clear} aria-label={t.final.transparent} onChange={() => setClear(true)} /><span className="checker" /></label>
          </div></fieldset>
        <div className="reveal-actions">
          <button type="button" className="btn" onClick={download} disabled={busy}><Icon name="download" size={20} />{t.final.download}</button>
          <button type="button" className="btn btn-line" onClick={() => { setCopied(''); setSend(true); }}><Icon name="whatsapp" size={20} />{t.final.send}</button>
          <Link className="btn btn-line" href={`/${lang}/create/`}><Icon name="edit" size={20} />{t.final.edit}</Link>
        </div>
        <div className="reveal-more"><button type="button" className="text-btn" onClick={sheet} disabled={busy}>{t.final.sheet}</button>{share && <button type="button" className="text-btn" onClick={native} disabled={busy}>{t.final.shareImage}</button>}</div>
        <p className="reveal-note" role="status">{note}</p>
        <p className="touch-only quiet">{t.final.saveHint}</p>
        <dl className="spec">
          <div><dt>{t.final.id}</dt><dd><strong dir="ltr">{id}</strong><small>{t.final.idNote}</small></dd></div>
          <div><dt>{t.final.flowers}</dt><dd><ul>{s.lines.map((l) => <li key={l}>{l}</li>)}</ul></dd></div>
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          <div><dt>{t.final.message}</dt><dd dir="auto">{cardText(t, design)}</dd></div>
        </dl>
      </div>
      <Dialog open={send} onClose={() => setSend(false)} label={t.whatsapp.title} closeLabel={t.final.close}>
        <h2>{t.whatsapp.title}</h2><p>{t.whatsapp.text}</p>
        <ol className="send-steps">
          <li><p>{t.whatsapp.step1}</p><button type="button" className="btn btn-line" onClick={download} disabled={busy}><Icon name="download" size={19} />{t.studio.download}</button></li>
          <li><p>{t.whatsapp.step2}</p><a className="btn" href={whatsappUrl(shop.whatsapp, message)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" size={20} />{t.whatsapp.open}</a>{!shop.whatsapp && <small>{t.whatsapp.noNumber}</small>}</li>
        </ol>
        <label className="field"><span className="legend">{t.whatsapp.messageLabel}</span><textarea ref={text} readOnly rows={9} value={message} dir="auto" /></label>
        <div className="row"><button type="button" className="text-btn" onClick={copy}>{t.whatsapp.copy}</button><span role="status">{note && busy ? note : copied === 'ok' ? t.whatsapp.copied : copied === 'no' ? t.whatsapp.copyFailed : ''}</span></div>
      </Dialog>
    </div>
  );
}
