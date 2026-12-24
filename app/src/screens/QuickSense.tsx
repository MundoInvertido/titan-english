import {useEffect, useState} from 'react';
import {knownSense, senseOf, spotKey, type Sense, type Spot} from '../data/senses';
import {nearTarget} from '../domain/quick-translate.mjs';

export interface Quick extends Sense { text: string; error: string }

/** Tradução do trecho no sentido da frase: espera a seleção parar; resposta de seleção antiga é descartada. */
export function useSense(spot: Spot | null, wait = 600): Quick | null {
  const [quick, setQuick] = useState<Quick | null>(null);
  const key = spot ? spotKey(spot) : '';
  useEffect(() => {
    if (!spot) { setQuick(null); return; }
    const base = {text: spot.text, translation: '', source: '', error: ''};
    const hit = knownSense(spot);
    setQuick({...base, ...hit});
    if (hit) return;
    let alive = true;
    const timer = setTimeout(() => {
      senseOf(spot)
        .then(r => { if (alive) setQuick({...base, ...r}); })
        .catch(e => { if (alive) setQuick({...base, error: (e as Error).message}); });
    }, wait);
    return () => { alive = false; clearTimeout(timer); };
  }, [key]);
  return quick;
}

/** O sentido em destaque e, abaixo, a frase traduzida com o trecho marcado. Só <span>: também aparece dentro de <p>. */
export function QuickSense({quick, quote = true}: {quick: Quick; quote?: boolean}) {
  const s = quick.sentence;
  return (
    <span className="quick">
      {quote && <span className="grifar-text">“{quick.text}”</span>}
      <span className={quick.error ? 'error' : 'quick-translation'}>{quick.error || quick.translation || 'Traduzindo…'}</span>
      {s && <span className={'quick-sentence' + (s.target ? '' : ' whole')}>{s.target ? nearTarget(s.before) : s.before}{s.target && <strong>{s.target}</strong>}{s.after}</span>}
      {quick.source && <span className="muted hint">{quick.source === 'google' ? 'Google Tradutor' : 'MyMemory'}{quick.alone && ' · trecho sem o contexto da frase'}</span>}
    </span>
  );
}

/** Sentido de um trecho já escolhido (palavras do Music depois de grifadas). */
export function SenseOf({spot}: {spot: Spot}) {
  const quick = useSense(spot, 0);
  return quick && <QuickSense quick={quick} quote={false} />;
}
