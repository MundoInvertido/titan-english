import {useState} from 'react';
import {ArrowDown, ArrowUp} from 'lucide-react';
import {DEFAULT_VOICE, saveVoice, type ProvidersDoc, type VoiceSettings} from '../data/providers';
import type {Settings} from '../data/cards';
import {synthesize, voiceConfig} from '../data/voice';
import {lastVoiceError} from '../data/audio-queue';
import {DEFAULT_INSTRUCTIONS, GEMINI_VOICES, OPENAI_TTS_MODELS, OPENAI_VOICES, VOICE_PROVIDERS, freshUsage, today, voiceName} from '../domain/voice.mjs';

type Fields = VoiceSettings['configs'][string];

/** Ordem e campos dos provedores de voz dos cards. Recriado quando o registro chega do banco (key no pai). */
export function Voice({providers, settings}: {providers: ProvidersDoc; settings: Settings}) {
  const start = providers.voice ?? DEFAULT_VOICE;
  const [order, setOrder] = useState<string[]>(start.order);
  const [configs, setConfigs] = useState<Record<string, Fields>>(start.configs);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [phrase, setPhrase] = useState('When the sunlight strikes raindrops in the air, they act as a prism and form a rainbow.');
  const usage = freshUsage(settings.voiceUsage, today(Date.now()));

  const used = (id: string) => order.includes(id);
  const toggle = (id: string) => setOrder(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id]);
  const move = (id: string, by: number) => setOrder(o => {
    const i = o.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= o.length) return o;
    const next = [...o]; [next[i], next[j]] = [next[j], next[i]]; return next;
  });
  const set = (id: string, patch: Fields) => setConfigs(c => ({...c, [id]: {...c[id], ...patch}}));
  const draft = (): ProvidersDoc => ({...providers, voice: {order, configs}});

  async function save() {
    setBusy(true); setError(''); setStatus('');
    try { await saveVoice({order, configs}); setStatus('Voz salva.'); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  async function test(id: string) {
    setBusy(true); setError(''); setStatus('');
    try {
      const mp3 = await synthesize(id, voiceConfig(draft(), id), phrase.trim() || 'This is a test.');
      await new Audio(`data:audio/mpeg;base64,${mp3}`).play().catch(() => {});
      setStatus(`Funcionou: ${Math.round(mp3.length * 0.75 / 1024)} KB.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const sorted = [...order.map(id => VOICE_PROVIDERS.find(p => p.id === id)!).filter(Boolean), ...VOICE_PROVIDERS.filter(p => !used(p.id))];

  return (
    <form className="new-text" onSubmit={e => { e.preventDefault(); void save(); }}>
      <h2>Voz dos cards</h2>
      <label>Frase de teste
        <textarea rows={3} value={phrase} onChange={e => setPhrase(e.target.value)} />
      </label>
      <p className="muted hint">Os cards novos ganham áudio sozinhos, com o app aberto, tentando os provedores marcados nesta ordem. Quando as cotas acabam, os cards usam a voz do navegador.</p>
      {VOICE_PROVIDERS.filter(p => used(p.id)).map(p => (
        <div key={p.id} className="stat"><span>Hoje: {p.label}</span><span>{usage.counts[p.id] ?? 0}{p.daily ? ` de ${p.daily}` : ''}{usage.exhausted.includes(p.id) ? ' (esgotado)' : ''}</span></div>
      ))}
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
              {p.needsKey && <label>Chave da API{(p.id === 'gemini' || p.id === 'openai') && ' (vazia: usa a do Provedor de IA)'}
                <input type="password" autoComplete="off" spellCheck={false} value={c.key ?? ''} onChange={e => set(p.id, {key: e.target.value})} />
              </label>}
              {p.id === 'openai' && <label>Endereço (URL base)
                <input type="url" value={c.baseUrl ?? ''} placeholder={p.baseUrl} onChange={e => set(p.id, {baseUrl: e.target.value})} />
              </label>}
              <label>Modelo (vazio: usa o padrão)
                <input list={`modelos-${p.id}`} value={c.model ?? ''} placeholder={p.model} onChange={e => set(p.id, {model: e.target.value})} />
                {p.id === 'openai' && <datalist id="modelos-openai">{OPENAI_TTS_MODELS.map(m => <option key={m} value={m} />)}</datalist>}
              </label>
              {p.id === 'firebase' || p.id === 'gemini'
                ? <label>Nome da voz
                    <select value={voiceName(p.id, c.voice)} onChange={e => set(p.id, {voice: e.target.value})}>
                      {GEMINI_VOICES.map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </label>
                : p.id === 'openai'
                ? <label>Voz
                    <select value={c.voice || p.voice} onChange={e => set(p.id, {voice: e.target.value})}>
                      {OPENAI_VOICES.map(v => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}
                    </select>
                  </label>
                : <label>ID da voz (não é a frase){p.id === 'elevenlabs' && ' — copie da biblioteca de vozes do ElevenLabs'}
                    <input value={c.voice ?? ''} placeholder={p.voice} onChange={e => set(p.id, {voice: e.target.value})} />
                  </label>}
              {p.id === 'openai' && (c.model || p.model) === 'gpt-4o-mini-tts' && <label>Instruções de voz (tom e ritmo; vazio: o padrão abaixo)
                <textarea rows={3} value={c.instructions ?? ''} placeholder={DEFAULT_INSTRUCTIONS} onChange={e => set(p.id, {instructions: e.target.value})} />
              </label>}
              <div className="row"><button type="button" className="btn quiet" disabled={busy} onClick={() => void test(p.id)}>{busy ? 'Aguarde…' : 'Testar com a frase acima'}</button></div>
            </>}
          </fieldset>
        );
      })}
      {lastVoiceError && <p className="muted hint">Último aviso da fila: {lastVoiceError}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      <div className="row hl-links"><button className="btn primary" type="submit" disabled={busy}>Salvar</button></div>
      <p className="muted hint">As chaves ficam no seu banco, só a sua conta as lê, e não entram no backup. A frase do card é enviada ao provedor de voz. O áudio é convertido em MP3 no seu aparelho pela biblioteca lamejs (licença LGPL).</p>
    </form>
  );
}
