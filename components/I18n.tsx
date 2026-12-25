'use client';
import { createContext, useContext } from 'react';
import type { Dict } from '@/lib/i18n';
import type { Locale } from '@/lib/types';

const Ctx = createContext<{ lang: Locale; t: Dict } | null>(null);
export function I18nProvider({ lang, t, children }: { lang: Locale; t: Dict; children: React.ReactNode }) {
  return <Ctx.Provider value={{ lang, t }}>{children}</Ctx.Provider>;
}
export function useT() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useT must be used inside I18nProvider');
  return v;
}
