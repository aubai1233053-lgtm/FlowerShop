'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useT } from '../I18n';
import { FlowerImage } from '../FlowerImage';
import { Reveal } from '../Reveal';
import { flowerById, swatch } from '@/lib/catalog';
import { fill, flowerName } from '@/lib/i18n';
import type { ColorId, FlowerId } from '@/lib/types';

const picks: [FlowerId, ColorId][] = [['peony', 'blush'], ['anemone', 'purple'], ['rose', 'cream'], ['ranunculus', 'orange'], ['tulip', 'red'], ['orchid', 'white']];

/** Six cut blooms standing on hairline stems of different heights. */
export function Featured() {
  const { t, lang } = useT();
  const [colors, setColors] = useState<Record<string, ColorId>>(Object.fromEntries(picks));
  return (
    <section className="featured">
      <div className="featured-head"><h2>{t.featured.title}</h2><p>{t.featured.text}</p></div>
      <Reveal as="ul" className="field-row">
        {picks.map(([id, first], i) => { const c = colors[id]!; return (
          <li key={id} style={{ '--i': i } as React.CSSProperties}>
            <div className="field-bloom"><FlowerImage flower={id} color={c} large sizes="(max-width: 1320px) 260px, 26vw" alt={flowerName(t, id, c)} /></div>
            <i className="field-stem" aria-hidden="true" />
            <h3>{t.flowers[id].name}</h3><p>{t.flowers[id].text}</p>
            <div className="dots" role="group" aria-label={`${t.flowers[id].name}: ${t.collection.color}`}>{[...new Set([first, ...flowerById[id].colors])].slice(0, 6).map((q) => <button key={q} type="button" aria-pressed={q === c} aria-label={fill('{c}', { c: t.colors[q] })} title={t.colors[q]} onClick={() => setColors((v) => ({ ...v, [id]: q }))}><span style={{ background: swatch[q] }} /></button>)}</div>
          </li>
        ); })}
      </Reveal>
      <Link className="text-link" href={`/${lang}/collection/`}>{t.featured.all}</Link>
    </section>
  );
}
