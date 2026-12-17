import {useState} from 'react';
import {ArrowDown, ArrowUp} from 'lucide-react';
import {clearKeys, saveProviders, type ProviderConfig, type ProvidersDoc} from '../data/providers';
import {askWith, lastLlmNotice} from '../data/llm';
import {buildTranslationPrompt, parseTranslation} from '../domain/gemini-format.mjs';
import {PROVIDERS, initialOrder, validateConfig} from '../domain/providers.mjs';

const fieldsOf = (p: ProvidersDoc, id: string): ProviderConfig => {
  const preset = PROVIDERS.find(x => x.id === id)!;
  const saved = p.configs[id] ?? {};
  return {key: saved.key ?? '', baseUrl: saved.baseUrl ?? '', model: saved.model || preset.model};
};

/** Lista em ordem dos provedores de IA de texto (Grifar e Gerar frases). Recriado quando o registro chega do banco (key no pai). */
export function Providers({providers}: {providers: ProvidersDoc}) {
  const [order, setOrder] = useState<string[]>(() => initialOrder(providers));
  const [configs, setConfigs] = useState<Record<string, ProviderConfig>>(() => Object.fromEntries(PROVIDERS.map(p => [p.id, fieldsOf(providers, p.id)])));
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const used = (id: string) => order.includes(id);
  const toggle = (id: string) => setOrder(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id]);
  const move = (id: string, by: number) => setOrder(o => {
    const i = o.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= o.length) return o;
    const next = [...o]; [next[i], next[j]] = [next[j], next[i]]; return next;
  });
  const set = (id: string, patch: ProviderConfig) => setConfigs(c => ({...c, [id]: {...c[id], ...patch}}));

  async function save() {
    if (!order.length) { setError('Marque ao menos um provedor.'); setStatus(''); return; }
    const invalid = order.map(id => [id, validateConfig(id, configs[id])] as const).find(([, msg]) => msg);
    if (invalid) { setError(`${PROVIDERS.find(p => p.id === invalid[0])!.label}: ${invalid[1]}`); setStatus(''); return; }
    setBusy(true); setError(''); setStatus('');
    try { await saveProviders(order, configs); setStatus('Lista salva.'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function test(id: string) {
    const invalid = validateConfig(id, configs[id]);
    if (invalid) { setError(invalid); setStatus(''); return; }
    setBusy(true); setError(''); setStatus('');
    try {
      const t = parseTranslation(await askWith(id, configs[id], buildTranslationPrompt('put on an act', 'They put on an act every day.')));
      if (!t) throw new Error('A IA respondeu em um formato inesperado. Troque o modelo.');
      setStatus(`Funcionou: “put on an act” → ${t.translation}`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function clear() {
    if (!confirm('Apagar todas as chaves salvas, inclusive as de voz? A IA volta para o Gemini pelo Firebase.')) return;
    try {
      await clearKeys();
      setOrder(['firebase']);
      setConfigs(Object.fromEntries(PROVIDERS.map(p => [p.id, {key: '', baseUrl: '', model: p.model}])));
      setError(''); setStatus('Chaves apagadas.');
    } catch (e) { setError((e as Error).message); }
  }

  const sorted = [...order.map(id => PROVIDERS.find(p => p.id === id)!).filter(Boolean), ...PROVIDERS.filter(p => !used(p.id))];
  const notice = lastLlmNotice();

  return (
    <form className="new-text" onSubmit={e => { e.preventDefault(); void save(); }}>
      <h2>Provedores de IA</h2>
      <p className="muted hint">Usados ao grifar e em Gerar frases, nesta ordem: se um falhar ou a cota acabar, o próximo é tentado sozinho. A tradução ao selecionar usa o Google Tradutor, com o MyMemory de reserva.</p>
      {sorted.map(p => {
        const c = configs[p.id] ?? {};
        const on = used(p.id);
        return (
          <fieldset key={p.id} className="voice-provider">
            <div className="row">
              <label className="prep-check"><input type="checkbox" checked={on} onChange={() => toggle(p.id)} /> {p.label}</label>
              {on && <>
                <button type="button" className="icon" aria-label={`Subir ${p.label}`} onClick={() => move(p.id, -1)}><ArrowUp size={16} /></button>
                <button type="button" className="icon" aria-label={`Descer ${p.label}`} onClick={() => move(p.id, 1)}><ArrowDown size={16} /></button>
              </>}
            </div>
            {on && <>
              {p.editableUrl && <label>Endereço (URL base)
                <input type="url" value={c.baseUrl ?? ''} onChange={e => set(p.id, {baseUrl: e.target.value})} placeholder="http://localhost:11434/v1" />
              </label>}
              {p.id !== 'firebase' && <>
                <label>Chave da API{!p.needsKey && ' (se o servidor pedir)'}
                  <input type="password" autoComplete="off" spellCheck={false} value={c.key ?? ''} onChange={e => set(p.id, {key: e.target.value})} />
                </label>
                <label>Modelo<input value={c.model ?? ''} onChange={e => set(p.id, {model: e.target.value})} /></label>
              </>}
              <div className="row"><button type="button" className="btn quiet" disabled={busy} onClick={() => void test(p.id)}>{busy ? 'Aguarde…' : 'Testar'}</button></div>
            </>}
          </fieldset>
        );
      })}
      {notice && <p className="muted hint">Último aviso: {notice}</p>}
      <p className="muted hint">As chaves ficam salvas no seu banco, só a sua conta as lê, e não entram no backup. Quem entrar na sua conta Google consegue lê-las: use uma chave com limite de gasto e revogue-a se perder o aparelho. O trecho grifado e a frase são enviados ao provedor que responder.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      <div className="row hl-links">
        <button className="btn primary" type="submit" disabled={busy}>Salvar</button>
        <button className="btn quiet" type="button" onClick={() => void clear()}>Apagar chaves</button>
      </div>
    </form>
  );
}
