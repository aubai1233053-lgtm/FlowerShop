import { countFlowers, linesOf } from './store';
import { assetsFor, ctx2d, forget, free, loadImage, makeCanvas, smallSrc } from './engine/images';
import { WORLD } from './engine/arrange';
import { boundsOf, drawBackground, drawBouquet, freeLayers, isDark, loadDesign, placeCard, wrapLines } from './engine/render';
import { cardFonts, readyCardFonts } from './fonts-canvas';
import { cardText, dirOf, fill, lineText, ribbonText, wrapText, type Dict } from './i18n';
import { DECOR_IDS, type Design, type Locale } from './types';

export type ExportBackground = Design['background'] | 'transparent';

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob | null>((r) => { try { c.toBlob(r, 'image/png'); } catch { r(null); } });

/** The finished piece: background, bouquet, card and a small signature line. No interface elements. */
export async function renderFinal(d: Design, bg: ExportBackground, id: string, t: Dict, width: number): Promise<HTMLCanvasElement> {
  const failed = await loadDesign(d, 'full');
  if (failed.length) { const again = await loadDesign(d, 'full'); if (again.length) throw new Error(again[0]); }
  await readyCardFonts(`${d.card.text}${t.brand}${id}`);
  const c = makeCanvas(width, width * (WORLD.h / WORLD.w)); const x = ctx2d(c); const k = width / WORLD.w;
  x.scale(k, k); x.imageSmoothingQuality = 'high';
  if (bg !== 'transparent') { drawBackground(x, bg, WORLD.w, WORLD.h); }
  x.save();
  // The camera moves in on small bouquets, so that every design fills its frame above the signature.
  const f0 = boundsOf(d); const z = Math.min(1.5, Math.max(0.8, Math.min(880 / (f0.r - f0.l), 1096 / (f0.b - f0.t))));
  x.translate(500, 606); x.scale(z, z); x.translate(-(f0.l + f0.r) / 2, -(f0.t + f0.b) / 2);
  drawBouquet(x, d, 'full', bg !== 'transparent'); placeCard(x, d, cardFonts()); freeLayers();
  x.restore();
  const f = cardFonts(); x.fillStyle = bg !== 'transparent' && isDark(bg) ? '#E9D3C4' : '#64202F'; x.textBaseline = 'alphabetic'; x.direction = 'ltr';
  x.font = `600 21px ${f.serif}`; x.textAlign = 'left'; x.fillText(t.brand, 44, 1216);
  x.font = `500 15px ${f.modern}`; x.textAlign = 'right'; x.fillText(id, 956, 1215);
  return c;
}

/** Renders as large as the device allows: some phones refuse very large canvases. */
export async function exportPng(d: Design, bg: ExportBackground, id: string, t: Dict): Promise<Blob> {
  for (const w of [2400, 1920, 1440]) {
    try {
      const c = await renderFinal(d, bg, id, t, w); const b = await toBlob(c); free(c);
      if (b && b.size > 20_000) return b;
    } catch (e) { if (w === 1440) throw e; forget(); }
  }
  throw new Error('No canvas size worked');
}

/** A separate sheet with everything a florist needs to rebuild the bouquet. */
export async function exportSheet(d: Design, id: string, t: Dict, lang: Locale): Promise<Blob> {
  const W = 1600; const M = 120; const rtl = dirOf(lang) === 'rtl'; const f = cardFonts();
  const pic = await renderFinal(d, d.background, id, t, 1240);
  await readyCardFonts(JSON.stringify([t.final, t.flowers, t.colors, d.card.text]));
  const lines = linesOf(d); const photos = await Promise.all(lines.map((l) => loadImage(smallSrc(assetsFor(`${l.flower}-${l.color}`)[0]!.src))));
  const extras = DECOR_IDS.filter((k) => d.decor[k]).map((k) => `${t.decor[k]} (${t.studio.amount[d.decor[k]]})`);
  const rows: [string, string][] = [[t.final.shape, t.shapes[d.shape].name], [t.final.wrapping, wrapText(t, d)], [t.final.ribbon, ribbonText(t, d)], [t.final.decorations, extras.join(t.format.list) || t.final.noDecor], [t.final.message, cardText(t, d)]];
  const probe = ctx2d(makeCanvas(10, 10)); probe.font = `400 32px ${f.modern}`;
  // Only the visitor's own words may run in another direction than the page.
  const wrapped = rows.map(([k, v], i) => [k, wrapLines(probe, v, W - M * 2 - 380).map((l) => (i === 4 ? l : { ...l, rtl }))] as const);
  const H = 1130 + 70 + Math.ceil(lines.length / 2) * 124 + 60 + wrapped.reduce((n, [, l]) => n + 44 * l.length + 40, 0) + 130;
  const c = makeCanvas(W, H); const x = ctx2d(c);
  x.fillStyle = '#FBF6F2'; x.fillRect(0, 0, W, H); x.direction = rtl ? 'rtl' : 'ltr';
  const start = rtl ? W - M : M; const side = rtl ? -1 : 1; x.textAlign = rtl ? 'right' : 'left'; x.textBaseline = 'middle';
  const pw = 760; const ph = 950; x.drawImage(pic, rtl ? W - M - pw : M, M, pw, ph);
  const tx = start + side * (pw + 70); const tw = W - M * 2 - pw - 70;
  x.fillStyle = '#4A101D'; x.font = `500 92px ${f.serif}`;
  wrapLines(x, t.final.sheetTitle, tw).forEach((l, i) => x.fillText(l.text, tx, M + 60 + i * 88));
  x.strokeStyle = '#7D1F32'; x.lineWidth = 2; const rule = (y: number, a = M, b = W - M) => { x.beginPath(); x.moveTo(a, y); x.lineTo(b, y); x.stroke(); };
  x.fillStyle = '#3b2b2f'; x.font = `400 30px ${f.modern}`; x.fillText(t.final.id, tx, M + ph - 116); x.font = `600 40px ${f.modern}`; x.fillStyle = '#1B191B'; x.fillText(id, tx, M + ph - 62);
  x.font = `400 28px ${f.modern}`; x.fillStyle = '#3b2b2f'; x.fillText(new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB', { dateStyle: 'long' }).format(new Date()), tx, M + ph - 10);
  let y = 1130; rule(y); y += 70;
  const cw = (W - M * 2) / 2;
  lines.forEach((l, i) => {
    const cx = start + side * (i % 2) * cw; const cy = y + Math.floor(i / 2) * 124 + 46; const a = assetsFor(`${l.flower}-${l.color}`)[0]!;
    const s = 104 / Math.max(a.w, a.h); const box = rtl ? cx - 110 : cx;
    x.drawImage(photos[i]!, box + (110 - a.w * s) / 2, cy - (a.h * s) / 2, a.w * s, a.h * s);
    x.fillStyle = '#1B191B'; x.font = `500 34px ${f.modern}`; x.fillText(lineText(t, l), cx + side * 136, cy);
  });
  y += Math.ceil(lines.length / 2) * 124 + 20; rule(y); y += 40;
  for (const [k, l] of wrapped) {
    x.font = `500 32px ${f.modern}`; x.fillStyle = '#7D1F32'; x.fillText(k, start, y + 24); x.font = `400 32px ${f.modern}`; x.fillStyle = '#1B191B';
    l.forEach((s, i) => { x.direction = s.rtl ? 'rtl' : 'ltr'; x.fillText(s.text, start + side * 380, y + 24 + i * 44); }); x.direction = rtl ? 'rtl' : 'ltr'; y += 44 * l.length + 40;
  }
  x.fillStyle = '#4A101D'; x.font = `600 38px ${f.serif}`; x.fillText(t.brand, start, H - 80);
  const b = await toBlob(c); free(c, pic);
  if (!b) throw new Error('Sheet could not be created');
  return b;
}

export function saveBlob(b: Blob, name: string) {
  const url = URL.createObjectURL(b); const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export const fileFor = (b: Blob, id: string) => new File([b], `${id}.png`, { type: 'image/png' });
export const canShareFiles = () => { try { return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'a.png', { type: 'image/png' })] }); } catch { return false; } };

export function summary(t: Dict, d: Design) {
  const extras = DECOR_IDS.filter((k) => d.decor[k]).map((k) => `${t.decor[k]} (${t.studio.amount[d.decor[k]]})`);
  return { lines: linesOf(d).map((l) => lineText(t, l)), extras, count: countFlowers(d) };
}

export function whatsappMessage(t: Dict, d: Design, id: string): string {
  const m = t.whatsapp.msg; const s = summary(t, d);
  return [
    m.hello, '', m.intro, '', `${m.id}: ${id}`, '', `${m.flowers}:`, ...s.lines.map((l) => `- ${l}`), '', `${m.shape}: ${t.shapes[d.shape].name}`, `${m.wrapping}: ${wrapText(t, d)}`, `${m.ribbon}: ${ribbonText(t, d)}`,
    ...(s.extras.length ? [`${m.decorations}: ${s.extras.join(t.format.list)}`] : []), ...(!d.card.on ? [] : d.card.text.trim() ? ['', `${m.card}:`, fill(t.format.quote, { text: d.card.text.trim() })] : ['', cardText(t, d)]), '', m.attach, '', m.ask, '', m.thanks,
  ].join('\n');
}
/** Without a shop number WhatsApp opens its own contact picker. */
export const whatsappUrl = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
