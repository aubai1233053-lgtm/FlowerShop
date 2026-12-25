'use client';
import { useId } from 'react';

export function Swatches<T extends string>({ legend, options, value, onChange, hex, name }: { legend: string; options: readonly T[]; value: T; onChange: (v: T) => void; hex: Record<T, string>; name: (v: T) => string }) {
  const id = useId();
  return (
    <fieldset className="field"><legend>{legend}<span>{name(value)}</span></legend>
      <div className="swatches">{options.map((o) => (
        <label key={o} className="swatch" title={name(o)}><input type="radio" name={id} value={o} checked={o === value} onChange={() => onChange(o)} aria-label={name(o)} /><span style={{ background: hex[o] }} /></label>
      ))}</div></fieldset>
  );
}

export function Choices<T extends string>({ legend, options, value, onChange, name, note, art, columns = 2 }: { legend: string; options: readonly T[]; value: T; onChange: (v: T) => void; name: (v: T) => string; note?: (v: T) => string; art?: (v: T) => React.ReactNode; columns?: 1 | 2 | 3 | 4 }) {
  const id = useId();
  return (
    <fieldset className="field"><legend>{legend}</legend>
      <div className="choices" data-columns={columns} data-art={art ? '' : undefined}>{options.map((o) => (
        <label key={o} className="choice"><input type="radio" name={id} value={o} checked={o === value} onChange={() => onChange(o)} />
          <span>{art?.(o)}<b>{name(o)}</b>{note && <small>{note(o)}</small>}</span></label>
      ))}</div></fieldset>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden="true" /></label>;
}
