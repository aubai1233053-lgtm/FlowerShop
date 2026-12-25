'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../I18n';
import { Icon, type IconName } from '../Icon';
import { Dialog } from '../Dialog';
import { BouquetCanvas, itemName } from './BouquetCanvas';
import { FlowerPanel } from './FlowerPanel';
import { CardPanel, ExtrasPanel, RibbonPanel, ShapePanel, WrapPanel } from './StylePanels';
import { LIMITS } from '@/lib/config';
import { canShareFiles, exportPng, fileFor, saveBlob } from '@/lib/export';
import { fill, flowerName } from '@/lib/i18n';
import { duplicate, layer, patchItem, without } from '@/lib/layers';
import { presets } from '@/lib/presets';
import { countFlowers, useStudio } from '@/lib/store';
import type { ColorId, FlowerId } from '@/lib/types';

type Tab = 'flowers' | 'shape' | 'wrap' | 'ribbon' | 'extras' | 'card';
const tabs: { id: Tab; icon: IconName }[] = [{ id: 'flowers', icon: 'flowers' }, { id: 'shape', icon: 'shape' }, { id: 'wrap', icon: 'wrap' }, { id: 'ribbon', icon: 'ribbon' }, { id: 'extras', icon: 'extras' }, { id: 'card', icon: 'card' }];

/** Puts the keyboard back on the bouquet when the button that was pressed goes away. */
const toCanvas = () => document.querySelector<HTMLElement>('.stage canvas')?.focus({ preventScroll: true });

export function Studio() {
  const { t, lang } = useT(); const router = useRouter();
  const s = useStudio(); const { design, selected, hydrated } = s;
  const [tab, setTab] = useState<Tab | null>('flowers'); const [style, setStyle] = useState<Exclude<Tab, 'flowers'>>('shape');
  const [ask, setAsk] = useState(false); const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; n: number; on: boolean } | null>(null); const [said, setSaid] = useState('');
  const count = countFlowers(design); const item = design.items.find((i) => i.id === selected);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined); const ready = useRef<{ design: typeof design; id: string; blob: Blob } | null>(null);

  const note = useCallback((text: string) => {
    clearTimeout(timer.current); setToast({ text, n: Date.now(), on: true });
    timer.current = setTimeout(() => { setToast((q) => q && { ...q, on: false }); timer.current = setTimeout(() => setToast(null), 400); }, Math.max(3200, text.length * 95)); // the words stay until the box has faded
  }, []);
  useEffect(() => { useStudio.getState().hydrate(); useStudio.getState().select(null); return () => clearTimeout(timer.current); }, []);
  const replaced = useStudio((q) => q.replaced);
  useEffect(() => { if (replaced) { note(t.studio.replaced); useStudio.setState({ replaced: false }); } }, [replaced, note, t]);
  // Phones have no room for the hint under the bouquet. They see it once, when nothing else is being said.
  const quiet = !toast; useEffect(() => {
    if (!hydrated || !count || !quiet || selected || !matchMedia('(max-width: 900px), (max-height: 520px)').matches) return;
    try { if (localStorage.getItem('efs-hint')) return; } catch { return; }
    const wait = setTimeout(() => { try { localStorage.setItem('efs-hint', '1'); } catch { /* storage is full */ } note(t.studio.touchHint); }, 1500); return () => clearTimeout(wait);
  }, [hydrated, count, quiet, selected, note, t]);
  useEffect(() => { document.body.classList.add('studio-open'); return () => document.body.classList.remove('studio-open'); }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (!(e.ctrlKey || e.metaKey) || /^(TEXTAREA|INPUT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'radio') return;
      const k = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : e.code.replace('Key', '').toLowerCase(); const st = useStudio.getState(); // by place on an Arabic keyboard
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); } else if (k === 'y') { e.preventDefault(); st.redo(); }
    };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, []);

  const add = useCallback((f: FlowerId, c: ColorId) => {
    if (useStudio.getState().addFlower(f, c)) setSaid(fill(t.studio.added, { name: flowerName(t, f, c) }));
    else note(fill(t.studio.full, { n: LIMITS.flowers }));
  }, [t, note]);
  const guard = () => { if (count) return true; note(t.studio.needFlowers); setTab('flowers'); return false; };
  const finish = () => { if (guard()) { s.finish(); router.push(`/${lang}/creation/`); } };
  const exportNow = async (share: boolean) => {
    if (!guard() || busy) return;
    setBusy(true);
    try {
      if (ready.current?.design !== design) { const id = s.finish(); ready.current = { design, id, blob: await exportPng(design, design.background, id, t) }; }
      const { id, blob } = ready.current; const file = fileFor(blob, id);
      if (share && canShareFiles()) {
        try { await navigator.share({ files: [file], title: t.brand, text: `${t.whatsapp.msg.id}: ${id}` }); note(t.studio.shared); }
        // Browsers open the share sheet only right after a tap. The picture is ready now, so the next one works.
        catch (e) { const { name } = e as DOMException; if (name === 'NotAllowedError') note(fill(t.studio.tapAgain, { name: t.studio.share })); else if (name !== 'AbortError') { saveBlob(blob, file.name); note(t.studio.saved); } }
      } else { saveBlob(blob, file.name); note(t.studio.saved); if (share) router.push(`/${lang}/creation/?send`); }
    } catch (e) { note((e as Error).message.startsWith('Could not load') ? t.studio.loadError : t.final.failed); } finally { setBusy(false); }
  };
  const act = (fn: (d: typeof design) => typeof design) => s.commit(fn);
  const remove = () => { if (!item) return; act((d) => without(d, item.id)); setSaid(fill(t.studio.removed, { name: itemName(t, item) })); toCanvas(); };
  const closePanel = () => { const at = tabs.findIndex((q) => q.id === tab); setTab(null); document.querySelectorAll<HTMLElement>('.dock button')[at]?.focus(); };

  const panel = (id: Tab) => id === 'flowers' ? <FlowerPanel onAdd={add} /> : id === 'shape' ? <ShapePanel /> : id === 'wrap' ? <WrapPanel /> : id === 'ribbon' ? <RibbonPanel /> : id === 'extras' ? <ExtrasPanel /> : <CardPanel />;
  const tool = (name: keyof typeof t.studio.tools, icon: IconName, fn: () => void, off = false) => <button key={name} type="button" className="tool" onClick={off ? undefined : fn} aria-disabled={off || undefined} title={t.studio.tools[name]} aria-label={t.studio.tools[name]}><Icon name={icon} size={20} /><span>{t.studio.tools[name]}</span></button>;

  return (
    // A picture that did not arrive leaves an empty place, not a broken frame.
    <div className="studio" data-sheet={tab ? '' : undefined} onErrorCapture={(e) => { if (e.target instanceof HTMLImageElement) e.target.style.visibility = 'hidden'; }} onLoadCapture={(e) => { if (e.target instanceof HTMLImageElement) e.target.style.visibility = ''; }}>
      <h1 className="sr">{t.studio.title}</h1>
      <header className="bar">
        <Link href={`/${lang}/`} className="bar-brand" aria-label={t.studio.exit}><Icon name="exit" className="flip" /><span>{t.brand}</span></Link>
        <div className="bar-mid">
          <button type="button" className="icon-btn" onClick={s.undo} disabled={!s.past.length} aria-label={t.studio.undo} title={t.studio.undo}><Icon name="undo" /></button>
          <button type="button" className="icon-btn" onClick={s.redo} disabled={!s.future.length} aria-label={t.studio.redo} title={t.studio.redo}><Icon name="redo" /></button>
          <button type="button" className="icon-btn" onClick={() => setAsk(true)} disabled={!design.items.length} aria-label={t.studio.reset} title={t.studio.reset}><Icon name="reset" /></button>
        </div>
        <div className="bar-end">
          <button type="button" className="bar-btn" onClick={finish} aria-label={t.studio.preview} title={t.studio.preview}><Icon name="eye" size={19} /><span>{t.studio.preview}</span></button>
          <button type="button" className="bar-btn" onClick={() => exportNow(false)} disabled={busy} aria-label={t.studio.download} title={t.studio.download}><Icon name="download" size={19} /><span>{t.studio.download}</span></button>
          <button type="button" className="bar-btn" onClick={() => exportNow(true)} disabled={busy} aria-label={t.studio.share} title={t.studio.share}><Icon name="share" size={19} /><span>{t.studio.share}</span></button>
          <button type="button" className="btn btn-s" onClick={finish}>{t.studio.finish}</button>
        </div>
      </header>

      <aside className="side side-a" aria-label={t.studio.flowers}><h2>{t.studio.flowers}</h2><div className="side-scroll"><FlowerPanel onAdd={add} /></div></aside>

      <section className="stage" aria-label={t.studio.title}>
        {hydrated && <BouquetCanvas design={design} editable selected={selected} label={t.studio.canvas} onAnnounce={setSaid} />}
        {hydrated && count === 0 && (
          <div className="stage-empty"><p className="stage-title">{t.studio.empty}</p><p>{t.studio.emptyText}</p><p className="stage-or">{t.studio.inspire}</p>
            <div>{presets.map((p, i) => <button key={i} type="button" className="text-btn" onClick={() => { s.load(p()); toCanvas(); }}>{t.studio.inspirations[i]}</button>)}</div></div>
        )}
        <div className="stage-foot">
          {item ? (
            <div className="tools" role="toolbar" aria-label={fill(t.studio.selected, { name: itemName(t, item) })}>
              {tool('left', 'rotateL', () => act((d) => patchItem(d, item.id, (i) => ({ rot: i.rot - 0.2 }))))}
              {tool('right', 'rotateR', () => act((d) => patchItem(d, item.id, (i) => ({ rot: i.rot + 0.2 }))))}
              {tool('smaller', 'smaller', () => act((d) => patchItem(d, item.id, (i) => ({ size: Math.max(40, i.size / 1.1) }))), item.size <= 40)}
              {tool('bigger', 'bigger', () => act((d) => patchItem(d, item.id, (i) => ({ size: Math.min(420, i.size * 1.1) }))), item.size >= 420)}
              {tool('back', 'back', () => act((d) => layer(d, item.id, -1)), layer(design, item.id, -1) === design)}
              {tool('front', 'front', () => act((d) => layer(d, item.id, 1)), layer(design, item.id, 1) === design)}
              {tool('copy', 'copy', () => { if (item.kind === 'flower' && count >= LIMITS.flowers) { note(fill(t.studio.full, { n: LIMITS.flowers })); return; } const c = duplicate(design, item.id); if (c) { act(() => c.design); s.select(c.id); } })}
              {tool('remove', 'trash', remove)}
            </div>
          ) : count > 0 && <><button type="button" className="btn btn-arrange" onClick={() => { s.shuffle(); setSaid(t.studio.arranged); }} title={t.studio.arrangeHint}><Icon name="sparkle" size={19} />{t.studio.arrange}</button><p className="stage-hint">{t.studio.hint}</p></>}
        </div>
        {count > 0 && <p className="stage-count">{count === 1 ? t.studio.oneStem : fill(t.studio.stems, { n: count })}</p>}
      </section>

      <aside className="side side-b" aria-label={t.studio.style}>
        <div className="tabs" role="tablist">{tabs.slice(1).map((q) => <button key={q.id} type="button" role="tab" id={`tab-${q.id}`} aria-selected={style === q.id} aria-controls="style-panel" onClick={() => setStyle(q.id as typeof style)}><Icon name={q.icon} /><span>{t.studio[q.id]}</span></button>)}</div>
        <div className="side-scroll" role="tabpanel" id="style-panel" aria-labelledby={`tab-${style}`} key={style}>{panel(style)}</div>
      </aside>

      <div className="sheet" data-open={tab ? '' : undefined}>
        {tab && <><div className="sheet-head"><h2>{t.studio[tab]}</h2><button type="button" className="icon-btn" onClick={closePanel} aria-label={t.studio.closePanel}><Icon name="close" /></button></div><div className="sheet-scroll" key={tab}>{panel(tab)}</div></>}
      </div>
      <nav className="dock" aria-label={t.studio.title}>{tabs.map((q) => <button key={q.id} type="button" aria-pressed={tab === q.id} onClick={() => setTab(tab === q.id ? null : q.id)}><Icon name={q.icon} /><span>{t.studio[q.id]}</span></button>)}</nav>

      <Dialog open={ask} onClose={() => setAsk(false)} label={t.studio.resetTitle} closeLabel={t.nav.close} className="dialog-s">
        <h2>{t.studio.resetTitle}</h2><p>{t.studio.resetText}</p>
        <div className="row"><button type="button" className="btn" onClick={() => { s.reset(); setAsk(false); }}>{t.studio.resetYes}</button><button type="button" className="text-btn" onClick={() => setAsk(false)}>{t.studio.cancel}</button></div>
      </Dialog>
      <div className="toast" role="status" data-on={toast?.on ? '' : undefined}>{busy ? t.final.working : toast && <span key={toast.n}>{toast.text}</span>}</div>
      {busy && <div className="working" aria-hidden="true"><span className="bud" />{t.final.working}</div>}
      <p className="sr" aria-live="polite">{said}</p>
    </div>
  );
}
