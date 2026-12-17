// Voz dos cards: pedidos, leitura do áudio e escolha do próximo trabalho da fila. Funções puras.
export const VOICE_PROVIDERS = [
  {id: 'firebase', label: 'Gemini pelo Firebase (grátis, 10 por dia)', daily: 10, needsKey: false, model: 'gemini-3.8-flash-tts', voice: 'Kore', baseUrl: ''},
  {id: 'gemini', label: 'Google Gemini (sua chave)', daily: 10, needsKey: true, model: 'gemini-3.8-flash-tts', voice: 'Kore', baseUrl: ''},
  {id: 'elevenlabs', label: 'ElevenLabs (plano grátis)', daily: null, needsKey: true, model: 'eleven_multilingual_v2', voice: '21m00Tcm4TlvDq8ikWAM', baseUrl: ''},
  {id: 'openai', label: 'Compatível com OpenAI (/audio/speech)', daily: null, needsKey: true, model: 'gpt-4o-mini-tts', voice: 'alloy', baseUrl: 'https://api.openai.com/v1'}
];

const preset = id => VOICE_PROVIDERS.find(p => p.id === id);

/** Vozes prontas do Gemini (nomes exatos; Kore, Zephyr, Puck e Charon testadas em 15/12). */
export const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];
export const OPENAI_TTS_MODELS = ['gpt-4o-mini-tts', 'tts-1', 'tts-1-hd'];
/** Instruções padrão (como no Aloud do usuário); só o gpt-4o-mini-tts as aceita. */
export const DEFAULT_INSTRUCTIONS = 'Speak at the speed of someone teaching another person a new language. Speak in American English.';

export const GEMINI_VOICES = ['Kore', 'Puck', 'Zephyr', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus'];

/** Nome da voz a enviar: no Gemini só nomes da lista (senão Kore); nos outros, o texto digitado ou o padrão. */
export function voiceName(id, value) {
  const v = String(value ?? '').trim();
  if (id === 'firebase' || id === 'gemini') return GEMINI_VOICES.includes(v) ? v : 'Kore';
  return v || preset(id)?.voice || '';
}
const str = v => String(v ?? '').trim();

/** Texto falado: a frente sem ** e com espaços normalizados. */
export const ttsText = front => String(front ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

/** Pedido HTTP de voz. A chave só vai em cabeçalho, nunca na URL nem em mensagem.
 * @returns {{url: string, init: {method: string, headers: Record<string, string>, body: string}}} */
export function speechRequest(id, config, text) {
  const p = preset(id);
  if (!p || id === 'firebase') throw new Error('Este provedor de voz não usa pedido direto.');
  const key = str(config?.key);
  if (!key) throw new Error(`Cole a chave de ${p.label}.`);
  const model = str(config.model) || p.model;
  const voice = voiceName(id, config.voice);
  if (id === 'gemini') return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    init: {method: 'POST', headers: {'Content-Type': 'application/json', 'x-goog-api-key': key}, body: JSON.stringify({
      contents: [{parts: [{text}]}],
      generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: voice}}}}
    })}
  };
  if (id === 'elevenlabs') return {
    url: `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`,
    init: {method: 'POST', headers: {'Content-Type': 'application/json', 'xi-api-key': key}, body: JSON.stringify({text, model_id: model})}
  };
  const base = (str(config.baseUrl) || p.baseUrl).replace(/\/+$/, '');
  return {
    url: `${base}/audio/speech`,
    init: {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${key}`}, body: JSON.stringify({
      model, voice, input: text, response_format: 'mp3',
      ...(model === 'gpt-4o-mini-tts' ? {instructions: str(config.instructions) || DEFAULT_INSTRUCTIONS} : {})
    })}
  };
}

const tag = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

/** Amostras de 16 bits e taxa, de um WAV (lê os blocos fmt e data) ou de PCM cru (taxa do tipo, 24000 por padrão). */
export function pcmFrom(bytes, mimeType) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 12 && tag(bytes, 0) === 'RIFF' && tag(bytes, 8) === 'WAVE') {
    let rate = 24000;
    for (let at = 12; at + 8 <= bytes.length;) {
      const id = tag(bytes, at), size = view.getUint32(at + 4, true);
      if (id === 'fmt ') rate = view.getUint32(at + 12, true);
      if (id === 'data') {
        const end = Math.min(at + 8 + size, bytes.length);
        return {samples: int16(bytes, at + 8, end), rate};
      }
      at += 8 + size + (size & 1);
    }
    return {samples: new Int16Array(0), rate};
  }
  const m = /rate=(\d+)/.exec(String(mimeType ?? ''));
  return {samples: int16(bytes, 0, bytes.length), rate: m ? Number(m[1]) : 24000};
}

function int16(bytes, start, end) {
  const n = (end - start) >> 1;
  const out = new Int16Array(n);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(start + i * 2, true);
  return out;
}

/** 429 e 402 (pagamento exigido) = cota do dia; 401/403 = chave; o resto é problema do provedor, não do card. */
export const classifyStatus = status => status === 429 || status === 402 ? 'quota' : status === 401 || status === 403 ? 'key' : 'provider';

const pad = n => String(n).padStart(2, '0');
export const today = now => { const d = new Date(now); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export const freshUsage = (usage, day) =>
  usage?.day === day ? {day, counts: {...usage.counts}, exhausted: [...usage.exhausted]} : {day, counts: {}, exhausted: []};

const CLAIM_MS = 120000;

/** Próximo card a receber áudio e o provedor a tentar; null se não houver. */
export function nextVoiceJob(cards, order, usage, day, skip, device, now) {
  const u = freshUsage(usage, day);
  const provider = order.find(id => {
    const p = preset(id);
    return p && !u.exhausted.includes(id) && !skip.providers.has(id) && (p.daily === null || (u.counts[id] ?? 0) < p.daily);
  });
  if (!provider) return null;
  const card = cards
    .filter(c => c.audioPending && !c.audio && !c.deleted && !skip.cards.has(c.id))
    .filter(c => !c.audioClaim || c.audioClaim.by === device || now - c.audioClaim.at >= CLAIM_MS)
    .sort((a, b) => a.createdAt - b.createdAt)[0];
  return card ? {card, provider} : null;
}

/** Resultado de uma tentativa: novo uso do dia e o que pular nesta sessão. */
export function applyOutcome(usage, day, provider, outcome) {
  const u = freshUsage(usage, day);
  const exhaust = () => { if (!u.exhausted.includes(provider)) u.exhausted.push(provider); };
  if (outcome === 'ok') {
    u.counts[provider] = (u.counts[provider] ?? 0) + 1;
    const daily = preset(provider)?.daily;
    if (daily != null && u.counts[provider] >= daily) exhaust();
  }
  if (outcome === 'quota') exhaust();
  // 'other' (rede, gravação) não pula nada: a fila tenta de novo depois do intervalo.
  return {usage: u, skipCard: outcome === 'bad-audio', skipProvider: outcome === 'key' || outcome === 'provider'};
}

export const VOICE_GAP_MS = 20000;

/** A fila só roda com internet, com login e 20 s depois do último pedido (0 = nunca pediu). */
export const shouldRun = (online, signedIn, lastAt, now) => online && signedIn && (lastAt === 0 || now - lastAt >= VOICE_GAP_MS);

export const pendingAudioCount = cards => cards.filter(c => c.audioPending && !c.audio && !c.deleted).length;
