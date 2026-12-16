import {useState} from 'react';
import {clearKeys, saveProvider, type ProviderConfig, type ProvidersDoc} from '../data/providers';
import {translateWithLlm} from '../data/llm';
import {PROVIDERS, validateConfig} from '../domain/providers.mjs';

const initial = (p: ProvidersDoc, id: string): ProviderConfig => {
  const preset = PROVIDERS.find(x => x.id === id)!;
  const saved = p.configs[id] ?? {};
  return {key: saved.key ?? '', baseUrl: saved.baseUrl ?? '', model: saved.model || preset.model};
};

/** Escolha do provedor de IA usado ao grifar. Recriado quando o primeiro registro chega do banco (key no pai). */
export function Providers({providers, save = saveProvider}: {providers: ProvidersDoc; save?: typeof saveProvider}) {
  const [id, setId] = useState(providers.llm);
  const [config, setConfig] = useState<ProviderConfig>(() => initial(providers, providers.llm));
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const preset = PROVIDERS.find(p => p.id === id) ?? PROVIDERS[0];
  const set = (patch: ProviderConfig) => setConfig(c => ({...c, ...patch}));

  function choose(next: string) { setId(next); setConfig(initial(providers, next)); setStatus(''); setError(''); }

  async function submit(test: boolean) {
    const invalid = validateConfig(id, config);
    if (invalid) { setError(invalid); setStatus(''); return; }
    setBusy(true); setError(''); setStatus('');
    try {
      if (test) {
        const t = await translateWithLlm('put on an act', 'They put on an act every day.', {llm: id, configs: {[id]: config}, updatedAt: 0});
        setStatus(`Funcionou: “put on an act” → ${t.translation}`);
      } else {
        await save(providers, id, config);
        setStatus('Provedor salvo.');
      }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function clear() {
    if (!confirm('Apagar todas as chaves salvas? A IA volta para o Gemini pelo Firebase.')) return;
    try {
      await clearKeys();
      setId('firebase'); setConfig({key: '', baseUrl: '', model: ''}); setError(''); setStatus('Chaves apagadas.');
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <form className="new-text" onSubmit={e => { e.preventDefault(); void submit(false); }}>
      <h2>Provedor de IA</h2>
      <p className="muted hint">Usado ao grifar, para o sentido no contexto e os exemplos. A tradução ao selecionar usa o Google Tradutor, com o MyMemory de reserva.</p>
      <label>Provedor
        <select value={id} onChange={e => choose(e.target.value)}>
          {PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      {preset.editableUrl && (
        <label>Endereço (URL base)
          <input type="url" value={config.baseUrl ?? ''} onChange={e => set({baseUrl: e.target.value})} placeholder="http://localhost:11434/v1" />
        </label>
      )}
      {id !== 'firebase' && (
        <>
          <label>Chave da API{!preset.needsKey && ' (se o servidor pedir)'}
            <input type="password" autoComplete="off" spellCheck={false} value={config.key ?? ''} onChange={e => set({key: e.target.value})} />
          </label>
          <label>Modelo
            <input value={config.model ?? ''} onChange={e => set({model: e.target.value})} />
          </label>
        </>
      )}
      <p className="muted hint">As chaves ficam salvas no seu banco, só a sua conta as lê, e não entram no backup. Quem entrar na sua conta Google consegue lê-las: use uma chave com limite de gasto e revogue-a se perder o aparelho. O trecho grifado e a frase são enviados ao provedor escolhido.</p>
      {error && <p className="error" role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      <div className="row hl-links">
        <button className="btn primary" type="submit" disabled={busy}>Salvar</button>
        <button className="btn" type="button" disabled={busy} onClick={() => void submit(true)}>{busy ? 'Aguarde…' : 'Testar'}</button>
        <button className="btn quiet" type="button" onClick={() => void clear()}>Apagar chaves</button>
      </div>
    </form>
  );
}
