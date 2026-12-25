'use client';
import { useEffect, useRef } from 'react';
import { ribbonHex } from '@/lib/catalog';
import { bowSprite, bowSrc, ctx2d, loadImage, smallSrc, STRAP_SRC, strapSprite, wrapSprite, wrapSrc } from '@/lib/engine/images';
import { CARD, drawCard } from '@/lib/engine/render';
import { STRAP } from '@/lib/engine/ribbon';
import { cardFonts, readyCardFonts } from '@/lib/fonts-canvas';
import type { Design, Shape, WrapColor, WrapStyle } from '@/lib/types';

/** Small live canvas that redraws whenever its key changes. */
function Mini({ w, h, k, load, draw, className }: { w: number; h: number; k: string; load: () => Promise<unknown>; draw: (x: CanvasRenderingContext2D) => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let on = true;
    load().then(() => { const c = ref.current; if (!on || !c) return; const x = ctx2d(c); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.scale(2, 2); x.imageSmoothingQuality = 'high'; draw(x); }).catch(() => undefined);
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- k captures every input of draw
  }, [k]);
  return <canvas ref={ref} width={w * 2} height={h * 2} style={{ aspectRatio: `${w}/${h}` }} className={className} aria-hidden="true" />;
}

const parts = ['back', 'skirt', 'front'] as const;
export function WrapPreview({ style, color }: { style: WrapStyle; color: WrapColor }) {
  return <Mini className="mini" w={104} h={104} k={`${style}${color}`} load={() => Promise.all(parts.map((p) => loadImage(smallSrc(wrapSrc(style, p)))))}
    draw={(x) => { for (const p of parts) { const s = wrapSprite(style, p, color, true); if (s) { const u = s.width / 1000; x.drawImage(s, 40 * u, 0, 920 * u, 940 * u, 0, 0, 104, 106); } } }} />;
}
export function BowPreview({ ribbon }: { ribbon: Design['ribbon'] }) {
  return <Mini className="mini" w={104} h={92} k={`${ribbon.style}${ribbon.color}${ribbon.material}`} load={() => Promise.all([loadImage(STRAP_SRC), loadImage(bowSrc(ribbon.style))])}
    draw={(x) => {
      const strap = strapSprite(ribbonHex[ribbon.color], ribbon.material); const z = 104 / 570; if (strap) x.drawImage(strap, (STRAP.x - 15) * z, (STRAP.y - 96) * z, STRAP.w * z, STRAP.h * z);
      const s = bowSprite(ribbon.style, ribbon.color, ribbon.material); if (s) { const u = s.width / 600; x.drawImage(s, 15 * u, 96 * u, 570 * u, 504 * u, 0, 0, 104, 92); } }} />;
}
export function CardPreview({ card, placeholder }: { card: Design['card']; placeholder: string }) {
  return <Mini className="card-preview" w={280} h={196} k={JSON.stringify([card.text, card.style, card.font, card.color, placeholder])} load={() => readyCardFonts(card.text || placeholder)}
    draw={(x) => { x.translate(140, 94); x.scale(258 / CARD.w, 258 / CARD.w); drawCard(x, { card }, cardFonts(), placeholder); }} />;
}

const dots: Record<Shape, [number, number, number][]> = {
  round: [[32, 15, 7], [20, 20, 6.5], [44, 20, 6.5], [26, 29, 6], [38, 29, 6], [32, 23, 6]],
  romantic: [[21, 13, 7.5], [43, 13, 7.5], [32, 21, 7.5], [20, 26, 6], [44, 26, 6], [32, 33, 5]],
  wildflower: [[20, 9, 4], [33, 5, 3.5], [45, 13, 4.5], [27, 18, 5], [39, 24, 4.5], [17, 24, 4], [30, 31, 4.5]],
  minimalist: [[37, 7, 6], [27, 19, 5.5], [36, 31, 5]],
  cascading: [[25, 14, 7], [38, 14, 6.5], [31, 25, 6.5], [43, 28, 5.5], [48, 38, 5], [52, 47, 3.8]],
  garden: [[13, 20, 7], [25, 13, 8], [40, 13, 8], [52, 20, 7], [32, 25, 8], [20, 30, 5.500], [45, 30, 5.500]],
};
export function ShapeArt({ shape }: { shape: Shape }) {
  return <svg className="shape-art" viewBox="0 0 64 64" aria-hidden="true"><path d={shape === 'minimalist' ? 'M24 32 32 52 40 32' : 'M15 32 30 52h4L49 32'} fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="m30 52-4 8h12l-4-8" fill="none" stroke="currentColor" strokeWidth="1.200" />
    {dots[shape].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="currentColor" fillOpacity={0.3 + (i % 3) * 0.16} stroke="currentColor" strokeWidth=".8" />)}</svg>;
}
