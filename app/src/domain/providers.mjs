// Provedores de IA compatíveis com /chat/completions. Funções puras (fetch injetável).
export const PROVIDERS = [
  {id: 'firebase', label: 'Gemini pelo Firebase (sem chave)', baseUrl: '', model: '', needsKey: false, editableUrl: false},
  {id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true, editableUrl: false},
  {id: 'gemini', label: 'Google Gemini (sua chave)', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', needsKey: true, editableUrl: false},
  {id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', needsKey: true, editableUrl: false},
  {id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', needsKey: true, editableUrl: false},
  {id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', needsKey: true, editableUrl: false},
  {id: 'custom', label: 'Endereço próprio (compatível com OpenAI)', baseUrl: '', model: '', needsKey: false, editableUrl: true}
];

const preset = id => PROVIDERS.find(p => p.id === id);

export function chatEndpoint(baseUrl) {
  const base = String(baseUrl ?? '').trim().replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname));
  } catch { return false; }
}

/** Mensagem de erro em português, ou null se a configuração serve. */
export function validateConfig(id, config = {}) {
  const p = preset(id);
  if (!p) return 'Provedor desconhecido.';
  if (id === 'firebase') return null;
  if (p.needsKey && !String(config.key ?? '').trim()) return 'Cole a chave do provedor.';
  if (p.editableUrl && !safeUrl(String(config.baseUrl ?? '').trim())) return 'O endereço precisa começar com https:// (ou ser http://localhost).';
  if (!String(config.model ?? '').trim()) return 'Informe o nome do modelo.';
  return null;
}

/** Uma chamada só. As mensagens de erro são nossas: o texto do servidor pode repetir a chave. */
export async function chatComplete(id, config, prompt, fetchFn = fetch) {
  const invalid = validateConfig(id, config);
  if (invalid) throw new Error(invalid);
  const p = preset(id);
  const headers = {'Content-Type': 'application/json'};
  const key = String(config.key ?? '').trim();
  if (key) headers.Authorization = `Bearer ${key}`;
  let res;
  try {
    res = await fetchFn(chatEndpoint(p.editableUrl ? config.baseUrl : p.baseUrl), {
      method: 'POST', headers,
      body: JSON.stringify({model: config.model.trim(), messages: [{role: 'user', content: prompt}]})
    });
  } catch { throw new Error(`Não consegui falar com ${p.label}. Confira a internet e o endereço.`); }
  if (res.status === 401 || res.status === 403) throw new Error(`${p.label} recusou a chave. Confira se ela está certa e ativa.`);
  if (res.status === 429) throw new Error(`${p.label}: limite ou cota atingida. Tente mais tarde.`);
  if (!res.ok) throw new Error(`${p.label} respondeu com erro ${res.status}. Confira o nome do modelo.`);
  let content;
  try { content = (await res.json())?.choices?.[0]?.message?.content; } catch { content = null; }
  if (typeof content !== 'string') throw new Error(`${p.label} respondeu em um formato inesperado.`);
  return content.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}
