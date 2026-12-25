import { assetsFor, smallSrc } from '@/lib/engine/images';
import type { ColorId, FlowerId } from '@/lib/types';

/** A cut-out bloom. `large` offers the full photo to big or dense screens. */
export function FlowerImage({ flower, color, alt = '', large, eager, className, sizes }: { flower: FlowerId; color: ColorId; alt?: string; large?: boolean; eager?: boolean; className?: string; sizes?: string }) {
  const a = assetsFor(`${flower}-${color}`)[0];
  if (!a) return null;
  const k = 440 / Math.max(a.w, a.h, 440); const sw = Math.round(a.w * k);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- images are pre-sized at build time for static hosting
    <img key={a.src} className={className} src={large ? a.src : smallSrc(a.src)} srcSet={large ? `${smallSrc(a.src)} ${sw}w, ${a.src} ${a.w}w` : undefined} sizes={large ? sizes ?? '320px' : undefined}
      width={a.w} height={a.h} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />
  );
}
