'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from './I18n';
import { Icon } from './Icon';
import { FlowerImage } from './FlowerImage';
import { Stepper } from './studio/FlowerPanel';
import { swatch, type Flower, type FlowerFamily } from '@/lib/catalog';
import { LIMITS } from '@/lib/config';
import { filterFlowers, isNew, type Filter } from '@/lib/filter';
import { fill, flowerName } from '@/lib/i18n';
import { ar } from '@/lib/i18n/ar';
import { en } from '@/lib/i18n/en';
import { countFlowers, countOf, linesOf, useStudio } from '@/lib/store';
import { COLOR_IDS, type ColorId } from '@/lib/types';

const families: (FlowerFamily | 'all')[] = ['all', 'statement', 'garden', 'exotic', 'delicate'];
const start: Filter = { query: '', family: 'all', color: 'any', sort: 'popular' };

export function Collection() {
  const { t, lang } = useT(); const [f, setF] = useState<Filter>(start); const set = (p: Partial<Filter>) => setF((v) => ({ ...v, ...p }));
  const design = useStudio((s) => s.design); const hydrated = useStudio((s) => s.hydrated); const [full, setFull] = useState(false);
  useEffect(() => useStudio.getState().hydrate(), []);
  const list = useMemo(() => filterFlowers(f), [f]); const n = hydrated ? countFlowers(design) : 0;
  const active = f.query !== '' || f.family !== 'all' || f.color !== 'any';
  return (
    <>
      <div className="filters">
        <label className="search"><Icon name="search" size={18} /><span className="sr">{t.collection.search}</span><input type="search" value={f.query} placeholder={t.collection.search} onChange={(e) => set({ query: e.target.value })} /></label>
        <div className="pills" role="group" aria-label={t.collection.type}>{families.map((q) => <button key={q} type="button" aria-pressed={f.family === q} onClick={() => set({ family: q })}>{q === 'all' ? t.collection.all : t.collection.families[q]}</button>)}</div>
        <label className="select"><span>{t.collection.sort}</span><select value={f.sort} onChange={(e) => set({ sort: e.target.value as Filter['sort'] })}><option value="popular">{t.collection.popular}</option><option value="recent">{t.collection.recent}</option></select></label>
        <div className="color-filter" role="group" aria-label={t.collection.color}><button type="button" aria-pressed={f.color === 'any'} className="any" onClick={() => set({ color: 'any' })}>{t.collection.anyColor}</button>{COLOR_IDS.map((c) => <button key={c} type="button" className="dot" aria-pressed={f.color === c} aria-label={t.colors[c]} title={t.colors[c]} onClick={() => set({ color: f.color === c ? 'any' : c })}><span style={{ background: swatch[c] }} /></button>)}</div>
      </div>
      <p className="results" role="status">{list.length === 1 ? t.collection.oneResult : fill(t.collection.results, { n: list.length })}{active && <button type="button" className="text-btn" onClick={() => setF({ ...start, sort: f.sort })}>{t.collection.clear}</button>}</p>
      {list.length === 0 ? <div className="no-results"><p>{t.collection.none}</p><p>{t.collection.noneHint}</p></div>
        : <ul className="flowers">{list.map((q, i) => <Bloom key={q.id} flower={q} eager={i < 3} prefer={f.color} onFull={() => setFull(true)} />)}</ul>}
      <div className="tray" data-on={n > 0 ? '' : undefined} inert={n === 0}>
        <div className="tray-flowers" aria-hidden="true">{linesOf(design).slice(0, 7).map((l) => <FlowerImage key={`${l.flower}${l.color}`} flower={l.flower} color={l.color} />)}</div>
        <p role="status">{full && n >= LIMITS.flowers ? fill(t.collection.full, { n: LIMITS.flowers }) : n === 1 ? t.collection.trayOne : fill(t.collection.tray, { n })}</p>
        <Link className="btn" href={`/${lang}/create/`}>{t.collection.trayOpen}</Link>
      </div>
    </>
  );
}

function Bloom({ flower: f, eager, prefer, onFull }: { flower: Flower; eager: boolean; prefer: ColorId | 'any'; onFull: () => void }) {
  const { t, lang } = useT(); const [pick, setPick] = useState<{ color: ColorId; under: ColorId | 'any' }>({ color: f.colors[0]!, under: 'any' });
  // A colour filter shows each flower in that colour until another one is picked.
  const own = prefer !== 'any' && pick.under !== prefer && f.colors.includes(prefer) ? prefer : pick.color;
  const n = useStudio((s) => (s.hydrated ? countOf(s.design, f.id, own) : 0)); const { addFlower, removeFlower } = useStudio.getState();
  const name = flowerName(t, f.id, own); const add = () => { if (!addFlower(f.id, own)) { follow.current = false; onFull(); } };
  // Add and the two counting buttons take each other's place: the keyboard goes along.
  const row = useRef<HTMLLIElement>(null); const follow = useRef(false);
  useEffect(() => { if (follow.current) { follow.current = false; row.current?.querySelector<HTMLElement>(n ? '.stepper button:last-child' : '.btn-add')?.focus({ preventScroll: true }); } }, [n]);
  const other = lang === 'en' ? ar.flowers[f.id].name : en.flowers[f.id].name;
  return (
    <li ref={row} className="bloom" data-in={n > 0 ? '' : undefined}>
      <div className="bloom-pic"><FlowerImage flower={f.id} color={own} alt={name} large eager={eager} sizes="(max-width: 620px) 74vw, (max-width: 1100px) 40vw, 26vw" />{isNew(f) && <span className="bloom-new">{t.collection.isNew}</span>}</div>
      <h2>{t.flowers[f.id].name} <span lang={lang === 'en' ? 'ar' : 'en'}>{other}</span></h2>
      <p>{t.flowers[f.id].text}</p>
      <div className="dots" role="group" aria-label={`${t.flowers[f.id].name}: ${t.collection.color}`}>{f.colors.map((c) => <button key={c} type="button" aria-pressed={c === own} aria-label={f.dyed?.includes(c) ? `${t.colors[c]} (${t.collection.dyed})` : t.colors[c]} title={t.colors[c]} onClick={() => setPick({ color: c, under: prefer })}><span style={{ background: swatch[c] }} /></button>)}<em>{t.colors[own]}{f.dyed?.includes(own) && ` (${t.collection.dyed})`}</em></div>
      {n === 0 ? <button type="button" className="btn btn-line btn-add" onClick={() => { follow.current = true; add(); }}><Icon name="plus" size={17} />{fill(t.collection.add, { name: t.flowers[f.id].name })}</button> : <Stepper n={n} name={name} less={() => { follow.current = n === 1; removeFlower(f.id, own); }} more={add} />}
    </li>
  );
}
