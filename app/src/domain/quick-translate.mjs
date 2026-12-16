// Tradução rápida da seleção: Google (endereço não oficial) com MyMemory de reserva. Uma tentativa em cada.
const MAX_CHARS = 1000;
const MYMEMORY_MAX_BYTES = 500;

export function parseGoogle(json) {
  const parts = Array.isArray(json) && Array.isArray(json[0]) ? json[0] : null;
  if (!parts) return null;
  const text = parts.map(p => (Array.isArray(p) && typeof p[0] === 'string' ? p[0] : '')).join('').trim();
  return text || null;
}

export function parseMyMemory(json) {
  if (!json || Number(json.responseStatus) !== 200) return null;
  const text = json.responseData?.translatedText;
  return typeof text === 'string' && text.trim() ? text.trim() : null;
}

async function attempt(url, parse, fetchFn) {
  try {
    const res = await fetchFn(url);
    return res.ok ? parse(await res.json()) : null;
  } catch { return null; }
}

export async function quickTranslate(text, fetchFn = fetch) {
  const q = String(text ?? '').trim();
  if (!q) throw new Error('Nada para traduzir.');
  if (q.length > MAX_CHARS) throw new Error(`Selecione até ${MAX_CHARS} caracteres para traduzir.`);
  const google = await attempt(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q=${encodeURIComponent(q)}`, parseGoogle, fetchFn);
  if (google) return {translation: google, source: 'google'};
  if (new TextEncoder().encode(q).length <= MYMEMORY_MAX_BYTES) {
    const memory = await attempt(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=en|pt-BR`, parseMyMemory, fetchFn);
    if (memory) return {translation: memory, source: 'mymemory'};
  }
  throw new Error('A tradução rápida não respondeu agora. Você ainda pode grifar.');
}
