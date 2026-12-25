'use client';
import { useEffect, useRef } from 'react';

/** Adds data-seen when the block scrolls into view; CSS decides what that looks like. */
export function Reveal({ children, className, as: Tag = 'div', ...rest }: { children: React.ReactNode; className?: string; as?: 'div' | 'section' | 'li' | 'ul' | 'ol' } & React.HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { el.dataset.seen = ''; io.disconnect(); } }, { rootMargin: '0px 0px -12% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const T = Tag as 'div';
  return <T ref={ref as React.RefObject<HTMLDivElement>} className={`reveal ${className ?? ''}`} {...rest}>{children}</T>;
}
