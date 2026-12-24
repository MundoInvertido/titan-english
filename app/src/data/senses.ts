import {translateSpot} from '../domain/quick-translate.mjs';

/** Trecho selecionado e o resto da frase em que ele está (spotIn). */
export interface Spot { before: string; text: string; after: string }
/** `alone`: o sentido é do trecho sozinho, sem o contexto. `sentence`: a frase traduzida, com o trecho em `target`. */
export interface Sense { translation: string; source: string; alone?: boolean; sentence?: {before: string; target: string; after: string} }

// Por trecho E frase: a mesma expressão tem outro sentido em outra frase. Só nesta sessão.
const known = new Map<string, Sense>();
const asking = new Map<string, Promise<Sense>>();

export const spotKey = (s: Spot) => JSON.stringify([s.before, s.text, s.after]);
export const knownSense = (s: Spot): Sense | undefined => known.get(spotKey(s));

/** Sentido do trecho na frase; pedidos iguais ao mesmo tempo viram um só. */
export function senseOf(spot: Spot): Promise<Sense> {
  const key = spotKey(spot);
  const hit = known.get(key);
  if (hit) return Promise.resolve(hit);
  let p = asking.get(key);
  if (!p) {
    p = (translateSpot(spot) as Promise<Sense>).then(r => { known.set(key, r); return r; }).finally(() => asking.delete(key));
    asking.set(key, p);
  }
  return p;
}
