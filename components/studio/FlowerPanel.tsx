'use client';
import { useMemo, useState } from 'react';
import { useT } from '../I18n';
import { Icon } from '../Icon';
import { FlowerImage } from '../FlowerImage';
import { preloadFlower } from './BouquetCanvas';
import { swatch } from '@/lib/catalog';
import { filterFlowers } from '@/lib/filter';
import { fill, flowerName } from '@/lib/i18n';
import { countOf, linesOf, useStudio } from '@/lib/store';
import type { ColorId, FlowerId } from '@/lib/types';

export function FlowerPanel({ onAdd }: { onAdd: (f: FlowerId, c: ColorId) => void }) {
  const { t } = useT();
  const design = useStudio((s) => s.design); const removeFlower = useStudio((s) => s.removeFlower);
  const [query, setQuery] = useState(''); const [open, setOpen] = useState<FlowerId | null>('rose');
  const list = useMemo(() => filterFlowers({ query, family: 'all', color: 'any', sort: 'popular' }), [query]);
  const lines = linesOf(design);
  // With the last stem its row goes away: the keyboard moves on to the next row, or to the list of flowers.
  const less = (e: React.MouseEvent, l: (typeof lines)[number]) => {
    const row = (e.currentTarget as HTMLElement).closest('li'); const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('button') ?? row?.closest('.lib')?.querySelector<HTMLElement>('.lib-head');
    removeFlower(l.flower, l.color); if (l.count === 1) next?.focus({ preventScroll: true });
  };
  return (
    <div className="lib">
      <label className="search"><Icon name="search" size={18} /><span className="sr">{t.studio.search}</span><input type="search" value={query} placeholder={t.studio.search} onChange={(e) => setQuery(e.target.value)} /></label>
      {lines.length > 0 && (
        <section className="basket" aria-label={t.studio.inBouquet}><h3>{t.studio.inBouquet}</h3>
          <ul>{lines.map((l) => { const n = flowerName(t, l.flower, l.color); return (
            <li key={`${l.flower}${l.color}`}><FlowerImage flower={l.flower} color={l.color} /><span>{n}</span><Stepper n={l.count} name={n} less={(e) => less(e, l)} more={() => onAdd(l.flower, l.color)} /></li>
          ); })}</ul></section>
      )}
      {list.length === 0 && <p className="quiet">{t.collection.none}</p>}
      <ul className="lib-list">
        {list.map((f) => {
          const on = open === f.id; const first = f.colors[0]!;
          return (
            <li key={f.id} data-open={on || undefined}>
              <button type="button" className="lib-head" aria-expanded={on} onClick={() => setOpen(on ? null : f.id)}><FlowerImage flower={f.id} color={first} /><span>{t.flowers[f.id].name}</span><Icon name={on ? 'minus' : 'plus'} size={17} /></button>
              {on && <div className="lib-colors">{f.colors.map((c) => { const n = flowerName(t, f.id, c); const k = countOf(design, f.id, c); return (
                <button key={c} type="button" className="lib-color" onClick={() => onAdd(f.id, c)} onPointerEnter={() => preloadFlower(f.id, c)} aria-label={fill(t.collection.add, { name: n })}>
                  <FlowerImage flower={f.id} color={c} /><i style={{ background: swatch[c] }} aria-hidden="true" /><span>{t.colors[c]}{f.dyed?.includes(c) && <small>{t.collection.dyed}</small>}</span>{k > 0 && <b>{k}</b>}</button>
              ); })}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Stepper({ n, name, less, more }: { n: number; name: string; less: (e: React.MouseEvent) => void; more: () => void }) {
  const { t } = useT();
  return <span className="stepper"><button type="button" onClick={less} aria-label={fill(t.collection.less, { name })} disabled={n === 0}><Icon name="minus" size={15} /></button><output aria-live="polite">{n}</output><button type="button" onClick={more} aria-label={fill(t.collection.more, { name })}><Icon name="plus" size={15} /></button></span>;
}
