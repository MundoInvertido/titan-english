// Ouvir em vídeos: funções puras em volta do widget do YouGlish.

export const ACCENTS = [
  {id: '', label: 'Todos'},
  {id: 'us', label: 'EUA'},
  {id: 'uk', label: 'Reino Unido'},
  {id: 'aus', label: 'Austrália'},
  {id: 'ca', label: 'Canadá'},
  {id: 'ie', label: 'Irlanda'},
  {id: 'sco', label: 'Escócia'},
  {id: 'nz', label: 'Nova Zelândia'}
];

export const accentOrDefault = stored => (ACCENTS.some(a => a.id && a.id === stored) ? stored : '');

const MAX_QUERY = 80;
const EDGES = /^["“”‘’'.,;:!?()[\]\s]+|["“”‘’'.,;:!?()[\]\s]+$/g;

/** Expressão pronta para a busca: sem marcação, aspas e pontuação nas pontas, até 80 caracteres sem partir palavra. */
export function queryOf(text) {
  let q = String(text ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').replace(EDGES, '');
  if (q.length > MAX_QUERY) {
    const cut = q.slice(0, MAX_QUERY + 1);
    const space = cut.lastIndexOf(' ');
    q = (space > 0 ? cut.slice(0, space) : q.slice(0, MAX_QUERY)).replace(EDGES, '');
  }
  return q;
}

const ENTITIES = {'&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>'};
const decode = s => s.replace(/&(amp|quot|#39|lt|gt);/g, m => ENTITIES[m]);

/** O widget manda a legenda codificada como endereço (%20, %5B…); texto comum, como "50% off", passa intacto. */
function unescapeUrl(s) {
  if (!/%[0-9a-f]{2}/i.test(s)) return s;
  try { return decodeURIComponent(s); } catch { return s; }
}

/** Legenda do widget dividida nas marcas [[[ ]]] que cercam a busca. */
export function captionSegments(raw) {
  const text = decode(unescapeUrl(String(raw ?? ''))).replace(/\s+/g, ' ');
  const out = [];
  text.split(/(\[\[\[[\s\S]*?\]\]\])/).forEach(part => {
    if (!part) return;
    const query = part.startsWith('[[[');
    out.push({text: query ? part.slice(3, -3) : part, query});
  });
  return out;
}

export const captionText = raw => captionSegments(raw).map(s => s.text).join('').replace(/\s+/g, ' ').trim();

/** O que o usuário vai repetir: a legenda atual ou, sem ela, a expressão. */
export function sayTarget(mode, caption, expression) {
  const c = String(caption ?? '').trim();
  return mode === 'caption' && c ? c : expression;
}

export const fetchMessage = total => (total > 0 ? '' : 'Nenhum vídeo com essa expressão.');
