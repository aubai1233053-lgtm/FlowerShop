'use client';
import { useId, useRef } from 'react';
import { useT } from '../I18n';
import { Choices, Swatches, Toggle } from './controls';
import { BowPreview, CardPreview, ShapeArt, WrapPreview } from './previews';
import { cardHex, ribbonHex, wrapHex } from '@/lib/catalog';
import { LIMITS } from '@/lib/config';
import { assetsFor, smallSrc } from '@/lib/engine/images';
import { fill } from '@/lib/i18n';
import { useStudio } from '@/lib/store';
import { CARD_COLORS, CARD_FONTS, CARD_STYLES, DECOR_IDS, RIBBON_COLORS, RIBBON_MATERIALS, RIBBON_PLACEMENTS, RIBBON_STYLES, SHAPES, WRAP_COLORS, WRAP_STYLES, type Design } from '@/lib/types';

const cardPaper = Object.fromEntries(CARD_COLORS.map((c) => [c, cardHex[c].paper])) as Record<(typeof CARD_COLORS)[number], string>;

export function ShapePanel() {
  const { t } = useT(); const shape = useStudio((s) => s.design.shape); const setShape = useStudio((s) => s.setShape);
  return <Choices legend={t.studio.shape} options={SHAPES} value={shape} onChange={setShape} name={(s) => t.shapes[s].name} note={(s) => t.shapes[s].text} art={(s) => <ShapeArt shape={s} />} />;
}
export function WrapPanel() {
  const { t } = useT(); const wrap = useStudio((s) => s.design.wrap); const commit = useStudio((s) => s.commit);
  const set = (p: Partial<Design['wrap']>) => commit((d) => ({ ...d, wrap: { ...d.wrap, ...p } }));
  return <><Swatches legend={t.studio.color} options={WRAP_COLORS} value={wrap.color} onChange={(color) => set({ color })} hex={wrapHex} name={(c) => t.colors[c]} />
    <Choices legend={t.studio.style} options={WRAP_STYLES} value={wrap.style} onChange={(style) => set({ style })} name={(s) => t.wraps[s]} art={(s) => <WrapPreview style={s} color={wrap.color} />} /></>;
}
export function RibbonPanel() {
  const { t } = useT(); const r = useStudio((s) => s.design.ribbon); const { commit, live, checkpoint } = useStudio.getState();
  const before = useRef<Design | null>(null);
  const set = (p: Partial<Design['ribbon']>) => commit((d) => ({ ...d, ribbon: { ...d.ribbon, ...p } }));
  const end = () => { if (before.current) { checkpoint(before.current); before.current = null; } };
  return (
    <><Toggle label={t.studio.addRibbon} checked={r.on} onChange={(on) => set({ on })} />
      {r.on && <>
        <Swatches legend={t.studio.color} options={RIBBON_COLORS} value={r.color} onChange={(color) => set({ color })} hex={ribbonHex} name={(c) => t.colors[c]} />
        <Choices legend={t.studio.style} options={RIBBON_STYLES} value={r.style} onChange={(style) => set({ style })} name={(s) => t.ribbonStyles[s]} art={(style) => <BowPreview ribbon={{ ...r, style }} />} />
        <Choices legend={t.studio.material} options={RIBBON_MATERIALS} value={r.material} onChange={(material) => set({ material })} name={(s) => t.materials[s]} />
        <label className="field range"><span className="legend">{t.studio.size}<span>{Math.round(r.size * 100)}%</span></span>
          <input type="range" min={0.5} max={1.4} step={0.05} value={r.size} onChange={(e) => { before.current ??= useStudio.getState().design; const size = Number(e.target.value); live((d) => ({ ...d, ribbon: { ...d.ribbon, size } })); }} onPointerUp={end} onKeyUp={end} onBlur={end} /></label>
        <Choices legend={t.studio.placement} options={RIBBON_PLACEMENTS} value={r.placement} onChange={(placement) => set({ placement })} name={(s) => t.placements[s]} columns={4} />
      </>}</>
  );
}
export function ExtrasPanel() {
  const { t } = useT(); const decor = useStudio((s) => s.design.decor); const setDecor = useStudio((s) => s.setDecor); const group = useId();
  return <ul className="extras">{DECOR_IDS.map((id) => { const a = assetsFor(`decor-${id}`)[0]; return (
    <li key={id}><span className="extras-art">{a && <img src={smallSrc(a.src)} alt="" loading="lazy" width={a.w} height={a.h} />}</span>
      <fieldset className="levels"><legend>{t.decor[id]}</legend><div>{t.studio.amount.map((label, n) => <label key={label}><input type="radio" name={`${group}${id}`} checked={decor[id] === n} onChange={() => setDecor(id, n)} /><span>{label}</span></label>)}</div></fieldset></li>
  ); })}</ul>;
}
export function CardPanel() {
  const { t } = useT(); const card = useStudio((s) => s.design.card); const { commit, live, checkpoint } = useStudio.getState(); const before = useRef<Design | null>(null);
  const set = (p: Partial<Design['card']>) => commit((d) => ({ ...d, card: { ...d.card, ...p } }));
  const end = () => { if (before.current) { checkpoint(before.current); before.current = null; } };
  return (
    <><Toggle label={t.studio.addCard} checked={card.on} onChange={(on) => set({ on })} />
      {card.on && <>
        <CardPreview card={card} placeholder={t.studio.messagePlaceholder} />
        <label className="field"><span className="legend">{t.studio.message}<span>{fill(t.studio.left, { n: LIMITS.message - card.text.length })}</span></span>
          <textarea rows={3} dir="auto" maxLength={LIMITS.message} value={card.text} placeholder={t.studio.messagePlaceholder} onBlur={end}
            onChange={(e) => { before.current ??= useStudio.getState().design; const text = e.target.value.slice(0, LIMITS.message); live((d) => ({ ...d, card: { ...d.card, text } })); }} /></label>
        <Choices legend={t.studio.font} options={CARD_FONTS} value={card.font} onChange={(font) => set({ font })} name={(s) => t.cardFonts[s]} columns={3} />
        <Choices legend={t.studio.style} options={CARD_STYLES} value={card.style} onChange={(style) => set({ style })} name={(s) => t.cardStyles[s]} />
        <Swatches legend={t.studio.color} options={CARD_COLORS} value={card.color} onChange={(color) => set({ color })} hex={cardPaper} name={(c) => t.colors[c]} />
        <p className="quiet">{t.studio.cardHint}</p>
      </>}</>
  );
}
