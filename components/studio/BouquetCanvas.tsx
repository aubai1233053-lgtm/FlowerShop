'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../I18n';
import { WORLD } from '@/lib/engine/arrange';
import { assetOf, ctx2d, forget, loadImage, readyImage, smallSrc } from '@/lib/engine/images';
import { boundsOf, CARD, CARD_ROT, designSources, drawBouquet, heightOf, hitTest, placeCard } from '@/lib/engine/render';
import { cardFonts, readyCardFonts } from '@/lib/fonts-canvas';
import { without } from '@/lib/layers';
import { useStudio } from '@/lib/store';
import { flowerName } from '@/lib/i18n';
import type { ColorId, DecorId, Design, FlowerId, Item } from '@/lib/types';

interface Props {
  design: Design;
  /** Enables selecting and moving. The design is then edited through the studio store. */
  editable?: boolean;
  selected?: string | null;
  label: string;
  className?: string;
  onAnnounce?: (s: string) => void;
}
interface View { s: number; x: number; y: number }
type Grab =
  | { mode: 'item'; id: string; dx: number; dy: number }
  | { mode: 'turn'; id: string; cx: number; cy: number; a0: number; d0: number; rot: number; size: number }
  | { mode: 'card'; dx: number; dy: number }
  | { mode: 'pinch'; id: string; a0: number; d0: number; rot: number; size: number; mx: number; my: number; x: number; y: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - (1 - t) ** 3;
const turnDelta = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export function itemName(t: ReturnType<typeof useT>['t'], i: Item) {
  return i.kind === 'flower' ? flowerName(t, i.ref as FlowerId, i.color as ColorId) : t.decor[i.ref as DecorId];
}

export function BouquetCanvas({ design, editable = false, selected = null, label, className, onAnnounce }: Props) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  // Everything the frame loop reads lives in one ref, so drawing never waits for React.
  const st = useRef({ target: design, shown: design, from: design, t0: 0, last: 0, view: { s: 0, x: 0, y: 0 } as View, w: 0, h: 0, raf: 0, selected, grab: null as Grab | null, before: null as Design | null, moved: false, reduce: false, detail: 1, placeholder: '' });
  st.current.selected = selected;
  st.current.placeholder = t.studio.messagePlaceholder;

  const fit = useCallback((d: Design): View => {
    const { w, h } = st.current; const b = boundsOf(d); const pad = Math.min(w, h) * 0.035 + 6;
    const s = Math.min((w - pad * 2) / (b.r - b.l), (h - pad * 2) / (b.b - b.t), 1.5);
    return { s, x: w / 2 - ((b.l + b.r) / 2) * s, y: h / 2 - ((b.t + b.b) / 2) * s };
  }, []);

  const draw = useCallback((now: number) => {
    const s = st.current; s.raf = 0;
    const c = canvas.current;
    if (!c || !s.w) return;
    const dragging = !!s.grab;
    const k = s.reduce ? 1 : clamp((now - s.t0) / 520, 0, 1); const e = ease(k);
    let d = s.target;
    if (k < 1 && !dragging) {
      const old = new Map(s.from.items.map((i) => [i.id, i]));
      d = {
        ...d, wrapScale: s.from.items.length ? s.from.wrapScale + (d.wrapScale - s.from.wrapScale) * e : d.wrapScale,
        items: d.items.map((i) => {
          const o = old.get(i.id);
          if (!o?.size) return { ...i, size: i.size * (0.35 + 0.65 * e), y: i.y - 46 * (1 - e) };
          return { ...i, x: o.x + (i.x - o.x) * e, y: o.y + (i.y - o.y) * e, size: o.size + (i.size - o.size) * e, rot: o.rot + turnDelta(o.rot, i.rot) * e };
        }),
      };
    }
    s.shown = d;
    let settling = k < 1;
    if (!dragging) {
      // The view follows at the same pace on every device, however many pictures a second it draws.
      const v = fit(s.target); const q = s.reduce || !s.view.s ? 1 : 1 - 0.84 ** ((s.last ? clamp(now - s.last, 4, 250) : 17) / 17);
      s.view = { s: s.view.s + (v.s - s.view.s) * q, x: s.view.x + (v.x - s.view.x) * q, y: s.view.y + (v.y - s.view.y) * q };
      if (Math.abs(v.s - s.view.s) * 1000 > 0.4 || Math.abs(v.x - s.view.x) > 0.3 || Math.abs(v.y - s.view.y) > 0.3) settling = true;
    }
    const dpr = c.width / s.w; const x = ctx2d(c);
    // A slow device draws moving flowers a little coarser, and sharp again as soon as they rest.
    const moving = settling || (dragging && s.moved);
    if (moving) requestAnimationFrame((next) => { const took = next - now; s.detail = clamp(s.detail + (took > 25 ? -0.12 : took < 18 ? 0.01 : 0), 0.5, 1); });
    const show = () => {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
      x.setTransform(s.view.s * dpr, 0, 0, s.view.s * dpr, s.view.x * dpr, s.view.y * dpr); x.imageSmoothingQuality = 'high';
      if (!d.items.some((i) => i.kind === 'flower')) return;
      drawBouquet(x, d, 'small', true, moving ? s.detail : 1);
      placeCard(x, d, cardFonts(), s.placeholder);
      const sel = editable && s.selected ? d.items.find((i) => i.id === s.selected) : undefined;
      if (sel) selection(x, sel, 1 / s.view.s);
    };
    // When a phone has no memory left for another canvas, everything painted ahead goes and the picture is drawn afresh.
    try { show(); } catch { forget(); try { show(); } catch { setStatus('error'); } }
    s.last = settling ? now : 0;
    if (settling) s.raf = requestAnimationFrame(draw);
  }, [editable, fit]);
  const paint = useCallback(() => { if (!st.current.raf) st.current.raf = requestAnimationFrame(draw); }, [draw]);

  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => { st.current.reduce = m.matches; };
    on(); m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = box.current; const c = canvas.current;
    if (!el || !c) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2);
      st.current.w = r.width; st.current.h = r.height;
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      st.current.view = fit(st.current.target);
      cancelAnimationFrame(st.current.raf); st.current.raf = 0; draw(performance.now());
    });
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(st.current.raf); st.current.raf = 0; };
  }, [draw, fit]);

  // A new design: load what is missing, then glide from the old arrangement to the new one.
  useEffect(() => {
    const s = st.current; let live = true;
    const missing = designSources(design, 'small').filter((q) => !readyImage(q));
    const live0 = s.grab !== null;
    s.from = s.shown; s.target = design;
    if (!live0 && s.from.items !== design.items) s.t0 = performance.now();
    paint();
    if (!missing.length) { setStatus('ready'); return; }
    Promise.allSettled(missing.map((q) => loadImage(q).then(() => { if (live) paint(); }))).then((r) => {
      if (live) setStatus(r.some((q) => q.status === 'rejected') ? 'error' : 'ready');
    });
    return () => { live = false; };
  }, [design, paint, attempt]);

  useEffect(paint, [selected, paint]);
  useEffect(() => { let on = true; if (design.card.on) readyCardFonts(design.card.text || t.studio.messagePlaceholder).then(() => { if (on) paint(); }); return () => { on = false; }; }, [design.card, paint, t]);

  // ---------------------------------------------------------------- pointers
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const local = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = (p: { x: number; y: number }) => { const v = st.current.view; return { x: (p.x - v.x) / v.s, y: (p.y - v.y) / v.s }; };
  const put = (id: string, p: Partial<Item>) => useStudio.getState().live((d) => ({ ...d, manual: true, items: d.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!editable || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const s = st.current; const p = local(e); const w = world(p); const store = useStudio.getState();
    // The pointer meets what can be seen right now, also while the flowers are still gliding into place.
    const here = new Set(store.design.items.map((i) => i.id)); const seen = { ...s.shown, items: s.shown.items.filter((i) => here.has(i.id)) };
    pointers.current.set(e.pointerId, p);
    try { canvas.current?.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
    s.shown = s.target; s.t0 = 0;
    if (pointers.current.size === 2) {
      const sel = store.design.items.find((i) => i.id === store.selected);
      if (!sel) { s.grab = null; return; }
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const m = world({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      s.before ??= store.design;
      s.grab = { mode: 'pinch', id: sel.id, a0: Math.atan2(b.y - a.y, b.x - a.x), d0: Math.hypot(b.x - a.x, b.y - a.y), rot: sel.rot, size: sel.size, mx: m.x, my: m.y, x: sel.x, y: sel.y };
      return;
    }
    s.before = store.design; s.moved = false;
    const sel = seen.items.find((i) => i.id === store.selected);
    if (sel) {
      const h = handleAt(sel, 1 / s.view.s);
      if (Math.hypot(w.x - h.x, w.y - h.y) * s.view.s < (e.pointerType === 'mouse' ? 16 : 26)) {
        s.grab = { mode: 'turn', id: sel.id, cx: sel.x, cy: sel.y, a0: Math.atan2(w.y - sel.y, w.x - sel.x), d0: Math.hypot(w.x - sel.x, w.y - sel.y), rot: sel.rot, size: sel.size };
        return;
      }
    }
    const { card } = store.design;
    if (card.on) {
      const c = Math.cos(-CARD_ROT); const q = Math.sin(-CARD_ROT); const dx = w.x - card.x; const dy = w.y - card.y;
      if (Math.abs(dx * c - dy * q) < CARD.w / 2 && Math.abs(dx * q + dy * c) < CARD.h / 2) { store.select(null); s.grab = { mode: 'card', dx, dy }; return; }
    }
    const slop = e.pointerType === 'mouse' ? 0 : 6;
    // A selected flower keeps priority, so it can be dragged even where others overlap it.
    const hit = sel && Math.hypot(w.x - sel.x, w.y - sel.y) < sel.size * 0.3 ? sel : hitTest(seen, w.x, w.y, slop);
    if (hit) {
      if (hit.id !== store.selected) { store.select(hit.id); onAnnounce?.(t.studio.selected.replace('{name}', itemName(t, hit))); }
      s.grab = { mode: 'item', id: hit.id, dx: w.x - hit.x, dy: w.y - hit.y };
    } else { store.select(null); s.grab = null; }
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!editable) return;
    const s = st.current; const p = local(e); const prev = pointers.current.get(e.pointerId);
    const c = canvas.current!;
    if (!prev) {
      if (e.pointerType === 'mouse') {
        const w = world(p); const sel = s.shown.items.find((i) => i.id === s.selected);
        const h = sel && handleAt(sel, 1 / s.view.s);
        c.style.cursor = h && Math.hypot(w.x - h.x, w.y - h.y) * s.view.s < 16 ? 'nwse-resize' : hitTest(s.shown, w.x, w.y) ? 'grab' : 'default';
      }
      return;
    }
    if (!s.moved && Math.hypot(p.x - prev.x, p.y - prev.y) < 4) return;
    s.moved = true;
    pointers.current.set(e.pointerId, p);
    const w = world(p); const g = s.grab;
    if (!g) return;
    c.style.cursor = 'grabbing';
    if (g.mode === 'item') put(g.id, { x: clamp(w.x - g.dx, 0, WORLD.w), y: clamp(w.y - g.dy, 0, WORLD.h) });
    else if (g.mode === 'card') useStudio.getState().live((d) => ({ ...d, card: { ...d.card, x: clamp(w.x - g.dx, 90, WORLD.w - 90), y: clamp(w.y - g.dy, 60, WORLD.h - 90) } }));
    else if (g.mode === 'turn') put(g.id, { rot: g.rot + Math.atan2(w.y - g.cy, w.x - g.cx) - g.a0, size: clamp((g.size * Math.hypot(w.x - g.cx, w.y - g.cy)) / g.d0, 40, 420) });
    else {
      const v = [...pointers.current.values()];
      if (v.length < 2) return;
      const [a, b] = v as [{ x: number; y: number }, { x: number; y: number }]; const m = world({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      put(g.id, { rot: g.rot + Math.atan2(b.y - a.y, b.x - a.x) - g.a0, size: clamp((g.size * Math.hypot(b.x - a.x, b.y - a.y)) / g.d0, 40, 420), x: clamp(g.x + m.x - g.mx, 0, WORLD.w), y: clamp(g.y + m.y - g.my, 0, WORLD.h) });
    }
  };

  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const s = st.current;
    if (pointers.current.size) {
      // One finger left after a pinch: carry on dragging from here without a jump.
      const g = s.grab; const it = g && 'id' in g ? useStudio.getState().design.items.find((i) => i.id === g.id) : undefined;
      const w = world([...pointers.current.values()][0]!);
      s.grab = it ? { mode: 'item', id: it.id, dx: w.x - it.x, dy: w.y - it.y } : null;
      return;
    }
    if (s.before && s.moved) useStudio.getState().checkpoint(s.before);
    s.before = null; s.grab = null; s.moved = false; s.shown = s.target; s.t0 = 0;
    if (canvas.current) canvas.current.style.cursor = '';
    paint();
  };

  // Holding an arrow key is one step for undo, however long it lasts.
  const held = useRef<Design | null>(null);
  const release = () => { if (held.current) { useStudio.getState().checkpoint(held.current); held.current = null; } };
  const key = (e: React.KeyboardEvent) => {
    if (!editable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) { release(); return; }
    const store = useStudio.getState(); const { items } = store.design; if (!items.some((i) => i.kind === 'flower')) return; const n = items.findIndex((i) => i.id === store.selected); const sel = items[n];
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const next = items[(n + (e.shiftKey ? -1 : 1) + items.length) % items.length]!;
      store.select(next.id); onAnnounce?.(t.studio.selected.replace('{name}', itemName(t, next)));
      return;
    }
    if (!sel) return;
    const step = e.shiftKey ? 24 : 6;
    const ch: Partial<Item> | undefined = {
      ArrowLeft: { x: clamp(sel.x - step, 0, WORLD.w) }, ArrowRight: { x: clamp(sel.x + step, 0, WORLD.w) }, ArrowUp: { y: clamp(sel.y - step, 0, WORLD.h) }, ArrowDown: { y: clamp(sel.y + step, 0, WORLD.h) },
      r: { rot: sel.rot + 0.13 }, R: { rot: sel.rot - 0.13 }, '+': { size: Math.min(sel.size * 1.06, 420) }, '=': { size: Math.min(sel.size * 1.06, 420) }, '-': { size: Math.max(sel.size / 1.06, 40) },
    }[e.code === 'KeyR' && !/^[a-z]$/i.test(e.key) ? (e.shiftKey ? 'R' : 'r') : e.key]; // the R key also turns with an Arabic keyboard
    if (ch) { e.preventDefault(); held.current ??= store.design; put(sel.id, ch); return; }
    release();
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); store.commit((d) => without(d, sel.id)); onAnnounce?.(t.studio.removed.replace('{name}', itemName(t, sel))); return; }
    if (e.key === 'Escape') store.select(null);
  };

  return (
    <div ref={box} className={`bouquet ${className ?? ''}`} data-status={status}>
      <canvas ref={canvas} role={editable ? 'application' : 'img'} aria-label={label} aria-describedby={editable ? 'canvas-keys' : undefined} tabIndex={editable ? 0 : undefined}
        style={editable ? { touchAction: 'none' } : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onKeyUp={release} onBlur={release} />
      {editable && <p id="canvas-keys" className="sr">{t.studio.canvasKeys}</p>}
      {status === 'loading' && design.items.some((i) => i.kind === 'flower') && <p className="bouquet-note"><span className="bud" aria-hidden="true" />{t.studio.loading}</p>}
      {status === 'error' && <p className="bouquet-note" role="alert">{t.studio.loadError}<button type="button" className="text-btn" onClick={() => { setStatus('loading'); setAttempt((n) => n + 1); for (const i of document.images) if (i.complete && !i.naturalWidth) i.src = i.src; /* small pictures that failed, too */ }}>{t.studio.retry}</button></p>}
    </div>
  );
}

/** Position of the turn-and-resize handle in world units. */
function handleAt(i: Item, px: number) {
  const r = Math.max(i.size, heightOf(i)) * 0.5 + 12 * px; const a = i.rot - Math.PI / 4;
  return { x: i.x + Math.cos(a) * r, y: i.y + Math.sin(a) * r };
}
function selection(x: CanvasRenderingContext2D, i: Item, px: number) {
  const r = Math.max(i.size, heightOf(i)) * 0.5 + 12 * px; const h = handleAt(i, px);
  x.save();
  for (const [w, c] of [[3.2, 'rgba(16,16,18,.55)'], [1.4, '#F0DCCB']] as const) {
    x.lineWidth = w * px; x.strokeStyle = c; x.beginPath(); x.arc(i.x, i.y, r, 0, Math.PI * 2); x.stroke();
  }
  x.beginPath(); x.arc(h.x, h.y, 11 * px, 0, Math.PI * 2); x.fillStyle = '#F4ECE8'; x.fill(); x.lineWidth = 1.5 * px; x.strokeStyle = '#7D1F32'; x.stroke();
  x.lineWidth = 1.7 * px; x.lineCap = 'round'; x.beginPath(); x.arc(h.x, h.y, 4.8 * px, -2.4, 1.9); x.stroke();
  x.restore();
}

export const preloadFlower = (f: FlowerId, c: ColorId) => { const a = assetOf({ kind: 'flower', ref: f, color: c, variant: 0 }); if (a) void loadImage(smallSrc(a.src)).catch(() => undefined); };
