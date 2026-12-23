// Mostra como o Titan divide um EPUB: node scripts/epub-report.mjs "<caminho do livro>"
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {openEpub} from '../src/epub/open.mjs';

const path = process.argv[2];
if (!path) { console.error('Uso: node scripts/epub-report.mjs "<caminho do livro>"'); process.exit(1); }
globalThis.DOMParser = new JSDOM('').window.DOMParser;

try {
  const book = await openEpub(new Uint8Array(await readFile(path)));
  console.log(`${book.title} — ${book.author || 'sem autor'} · capa: ${book.cover ? 'sim' : 'não'} · itens no sumário: ${book.toc.length}`);
  book.parts.forEach((p, i) => {
    const chars = p.paragraphs.reduce((n, s) => n + s.length, 0);
    console.log(`${String(i + 1).padStart(3)}. ${p.title} | ${p.paragraphs.length} parágrafos | ${chars} letras | ${p.paragraphs[0]?.slice(0, 60) ?? ''}`);
  });
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
