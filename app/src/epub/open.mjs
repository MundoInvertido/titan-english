// Abre um arquivo EPUB no navegador e devolve o livro em texto. O conteúdo nunca vira HTML na página.
// Motor: foliate-js (MIT), https://github.com/johnfactotum/foliate-js, commit 78914aef4466eb960965702401634c2cb348e9b1,
// só epub.js e epubcfi.js, sem alterações, em src/vendor/foliate.
import {unzip} from 'fflate';
import {EPUB} from '../vendor/foliate/epub.js';
import {buildBook, extractBlocks} from '../domain/book.mjs';

const MEDIA = /\.(jpe?g|png|gif|webp|avif|bmp|svg|css|js|[ot]tf|ttc|woff2?|mp3|m4a|mp4|ogg|webm)$/i;
/** Embaralhar as fontes não é proteção do livro: o texto continua legível. */
const FONT_ONLY = new Set(['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']);
const ENCRYPTION = 'META-INF/encryption.xml';

const INVALID = 'Este arquivo não é um EPUB válido.';
const DRM = 'Este livro tem proteção (DRM) e não pode ser aberto aqui.';
const NO_TEXT = 'Este livro não tem texto para estudar (só imagens).';

/** @returns {Promise<Record<string, Uint8Array>>} */
const extract = (bytes, filter) => new Promise((resolve, reject) => {
  unzip(bytes, {filter: f => !f.name.endsWith('/') && filter(f.name)}, (error, files) => (error ? reject(error) : resolve(files)));
});

/** No HTML, <title/> ou <script/> engoliriam o resto do arquivo: abre e fecha as tags autofechadas que não são vazias. */
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const closeTags = text => text.replace(/<([a-z][\w:.-]*)([^<>]*)\/>/gi, (tag, name, attrs) => (VOID.test(name) ? tag : `<${name}${attrs}></${name}>`));

function decode(data) {
  const utf16 = data[0] === 0xFF && data[1] === 0xFE ? 'utf-16le' : data[0] === 0xFE && data[1] === 0xFF ? 'utf-16be' : 'utf-8';
  return new TextDecoder(utf16).decode(data);
}

function hasDrm(xml) {
  return [...xml.matchAll(/<(?:[\w.-]+:)?EncryptionMethod\b[^>]*?\bAlgorithm\s*=\s*["']([^"']*)["']/g)].some(m => !FONT_ONLY.has(m[1]));
}

/** Texto simples, um por idioma, objeto com `name` ou lista. */
function plain(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(', ');
  return plain('name' in value ? value.name : Object.values(value)[0]);
}

function flatten(items, depth = 0) {
  return (items ?? []).flatMap(it => [
    ...(it.href && it.label?.trim() ? [{label: it.label.trim(), href: it.href, depth}] : []),
    ...flatten(it.subitems, depth + 1)
  ]);
}

/**
 * @param {Uint8Array} bytes
 * @returns {Promise<{title: string, author: string, parts: any[], toc: any[], cover: Blob | null}>}
 */
export async function openEpub(bytes) {
  let files;
  try { files = await extract(bytes, name => !MEDIA.test(name)); } catch { throw new Error(INVALID); }

  const find = (from, name) => {
    if (from[name]) return from[name];
    try { return from[decodeURIComponent(name)]; } catch { return undefined; }
  };
  const encryption = files[ENCRYPTION];
  if (encryption && hasDrm(decode(encryption))) throw new Error(DRM);

  const book = new EPUB({
    // As fontes não são usadas: sem a lista de embaralhadas, uma chave ausente não impede o livro de abrir.
    loadText: name => { const data = name === ENCRYPTION ? undefined : find(files, name); return data ? decode(data) : null; },
    loadBlob: async name => {
      const data = find(files, name) ?? find(await extract(bytes, n => n === name || n === safeDecode(name)), name);
      if (!data) throw new Error(`Arquivo ausente no livro: ${name}`);
      return new Blob([data]);
    },
    getSize: name => find(files, name)?.length ?? 0
  });
  try { await book.init(); } catch { throw new Error(INVALID); }

  const sections = [];
  for (const section of book.sections) {
    if (section.linear === 'no') continue;
    const data = find(files, section.id);
    if (!data) continue;
    const text = decode(data);
    let doc = new DOMParser().parseFromString(text, 'application/xhtml+xml');
    if (doc.querySelector('parsererror') || !doc.querySelector('body')) doc = new DOMParser().parseFromString(closeTags(text), 'text/html');
    const body = doc.querySelector('body');
    if (body) sections.push({href: section.id, ...extractBlocks(body)});
  }

  const {parts, toc} = buildBook(sections, flatten(book.toc));
  if (!parts.length) throw new Error(NO_TEXT);
  const cover = await book.getCover().catch(() => null);
  return {title: plain(book.metadata?.title) || 'Livro sem título', author: plain(book.metadata?.author), parts, toc, cover};
}

function safeDecode(name) {
  try { return decodeURIComponent(name); } catch { return name; }
}
