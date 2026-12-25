'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../I18n';
import { Icon } from '../Icon';
import { FlowerImage } from '../FlowerImage';
import { BouquetCanvas } from '../studio/BouquetCanvas';
import { wrapHex } from '@/lib/catalog';
import { rearranged } from '@/lib/engine/arrange';
import { newSeed, uid } from '@/lib/engine/random';
import { fill, flowerName } from '@/lib/i18n';
import { countFlowers, designFrom, emptyDesign, useStudio } from '@/lib/store';
import type { ColorId, FlowerId, WrapColor } from '@/lib/types';

const offer: [FlowerId, ColorId][] = [['rose', 'red'], ['peony', 'blush'], ['ranunculus', 'peach'], ['anemone', 'white'], ['hydrangea', 'blue'], ['tulip', 'purple'], ['lily', 'pink'], ['daisy', 'white']];
const papers: WrapColor[] = ['ivory', 'blush', 'champagne', 'burgundy', 'black'];
const MAX = 24;

/** A small working piece of the studio on the homepage. */
export function Taste() {
  const { t, lang } = useT(); const router = useRouter(); const ref = useRef<HTMLElement>(null); const [seen, setSeen] = useState(false); const [note, setNote] = useState('');
  const [d, setD] = useState(() => designFrom([['peony', 'blush', 3], ['rose', 'red', 4], ['anemone', 'white', 3]], { shape: 'romantic', seed: 5, wrap: { style: 'matte', color: 'ivory' }, ribbon: { ...emptyDesign().ribbon, color: 'burgundy' }, decor: { ...emptyDesign().decor, greenery: 1, gypsophila: 1 } }));
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: '300px' }); if (ref.current) io.observe(ref.current); return () => io.disconnect(); }, []);
  const add = (flower: FlowerId, color: ColorId) => {
    if (countFlowers(d) >= MAX) { setNote(fill(t.taste.full, { n: MAX })); return; }
    setD((v) => rearranged({ ...v, items: [...v.items, { id: uid(), kind: 'flower', ref: flower, color, variant: 0, x: 0, y: 0, size: 0, rot: 0, tilt: 0, tiltDir: 0, flip: false, over: false }] }));
    setNote(fill(t.studio.added, { name: flowerName(t, flower, color) }));
  };
  const open = () => { const s = useStudio.getState(); s.hydrate(); s.load(d); router.push(`/${lang}/create/`); };
  return (
    <section className="taste" ref={ref}>
      <div className="taste-copy">
        <h2>{t.taste.title}</h2><p>{t.taste.text}</p>
        <h3>{t.taste.pick}</h3>
        <ul className="taste-pick">{offer.map(([f, c]) => <li key={f}><button type="button" onClick={() => add(f, c)} aria-label={fill(t.collection.add, { name: flowerName(t, f, c) })} title={flowerName(t, f, c)}><FlowerImage flower={f} color={c} /><Icon name="plus" size={14} /></button></li>)}</ul>
        <fieldset className="field"><legend>{t.taste.wrap}<span>{t.colors[d.wrap.color]}</span></legend><div className="swatches">{papers.map((p) => <label key={p} className="swatch" title={t.colors[p]}><input type="radio" name="taste-paper" checked={d.wrap.color === p} aria-label={t.colors[p]} onChange={() => setD((v) => ({ ...v, wrap: { ...v.wrap, color: p } }))} /><span style={{ background: wrapHex[p] }} /></label>)}</div></fieldset>
        <div className="row"><button type="button" className="btn" onClick={open}>{t.taste.open}</button><button type="button" className="text-btn" onClick={() => setD((v) => rearranged(v, newSeed()))}>{t.taste.again}</button></div>
        <p className="taste-note" role="status">{note}</p>
      </div>
      <div className="taste-stage">{seen && <BouquetCanvas design={d} label={t.taste.canvas} />}</div>
    </section>
  );
}
