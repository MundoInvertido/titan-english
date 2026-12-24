import type {ReactNode} from 'react';
import {LINES, SIZES} from '../domain/reader.mjs';
import type {Prefs} from './BookReader';

const PAPERS = [['auto', 'Automático'], ['light', 'Claro'], ['sepia', 'Sépia'], ['dark', 'Escuro'], ['black', 'Preto']] as const;
const FONTS = [['literata', 'Literata'], ['outfit', 'Outfit'], ['instrument', 'Instrument']] as const;
const MARGINS = [['narrow', 'Estreitas'], ['medium', 'Médias'], ['wide', 'Largas']] as const;
const ALIGNS = [['justify', 'Justificado'], ['left', 'À esquerda']] as const;
const MODES = [['pages', 'Páginas'], ['scroll', 'Rolagem']] as const;

/** Painel Aa: aparência da página, lembrada no aparelho. */
export function BookSettings({prefs, onChange}: {prefs: Prefs; onChange: (change: Partial<Prefs>) => void}) {
  const size = SIZES.indexOf(prefs.size);
  function choices<K extends keyof Prefs>(label: string, key: K, options: readonly (readonly [Prefs[K], ReactNode])[]) {
    return (
      <div className="bk-setting">
        <span className="muted">{label}</span>
        <div className="listen-rates" role="group" aria-label={label}>
          {options.map(([value, name]) => (
            <button key={String(value)} className={prefs[key] === value ? 'on' : ''} aria-pressed={prefs[key] === value}
              data-face={key === 'font' ? String(value) : undefined} onClick={() => onChange({[key]: value} as Partial<Prefs>)}>{name}</button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="bk-papers" role="group" aria-label="Papel">
        {PAPERS.map(([value, name]) => (
          <button key={value} data-swatch={value} aria-pressed={prefs.paper === value} onClick={() => onChange({paper: value})}><span aria-hidden="true">Aa</span>{name}</button>
        ))}
      </div>
      <div className="bk-setting">
        <span className="muted">Tamanho</span>
        <div className="listen-rates" role="group" aria-label="Tamanho da letra">
          <button aria-label="Diminuir a letra" title="Diminuir a letra" disabled={size === 0} onClick={() => onChange({size: SIZES[size - 1]})}>A−</button>
          <button aria-label="Aumentar a letra" title="Aumentar a letra" disabled={size === SIZES.length - 1} onClick={() => onChange({size: SIZES[size + 1]})}>A+</button>
        </div>
      </div>
      {choices('Letra', 'font', FONTS)}
      {choices('Entrelinha', 'line', LINES.map(l => [l, String(l).replace('.', ',')] as const))}
      {choices('Margens', 'margin', MARGINS)}
      {choices('Alinhamento', 'align', ALIGNS)}
      {choices('Leitura', 'mode', MODES)}
    </>
  );
}
