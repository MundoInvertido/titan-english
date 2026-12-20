// Markdown do livro (English From Zero to Fluent, arquivos .mdx) → blocos simples.
// Nunca devolve HTML: só texto marcado, que a tela monta com elementos React.

/** Separa o cabeçalho `---` (id, title, tags) do corpo. */
export function stripFrontmatter(src) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(src);
  if (!m) return {meta: {}, body: src};
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v) && kv[1] === 'tags') { meta.tags = v.slice(1, -1).split(',').map(s => s.trim()).filter(Boolean); continue; }
    v = v.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
    meta[kv[1]] = v;
  }
  return {meta, body: src.slice(m[0].length)};
}

const TAGS = {i: 'i', em: 'i', b: 'b', strong: 'b'};

/** Texto de uma linha → pedaços com negrito, itálico e código. HTML desconhecido some (fica o texto dentro). */
export function parseInline(text) {
  let s = text
    .replace(/\{\{c\d+::([^}]*)\}\}/g, '$1')
    .replace(/\{\s*[A-Za-z_]\w*\s*\}/g, '')
    .replace(/<br\s*\/?>/gi, '\u0000br\u0000')
    .replace(/<(i|em|b|strong)>([\s\S]*?)<\/\1>/gi, (_, tag, inner) => `\u0000${TAGS[tag.toLowerCase()]}\u0001${inner.replace(/<[^>]*>/g, '')}\u0000`)
    .replace(/<\/?[A-Za-z][^>]*>/g, '');
  s = s.replace(/ {2,}/g, ' ');
  const out = [];
  const push = (t, v) => {
    if (t === 'text') {
      if (!v) return;
      const last = out[out.length - 1];
      if (last && last.t === 'text') { last.v += v; return; }
    }
    out.push(t === 'br' ? {t: 'br'} : {t, v});
  };
  // Marcadores: \0br\0, \0tag\1texto\0, ***x***, **x**, *x*, _x_, `x`
  const re = /\u0000br\u0000|\u0000(i|b)\u0001([^\u0000]*)\u0000|\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|`([^`]+)`/g;
  let at = 0, m;
  while ((m = re.exec(s))) {
    push('text', s.slice(at, m.index));
    if (m[0] === '\u0000br\u0000') push('br');
    else if (m[1]) push(m[1], m[2]);
    else if (m[3]) push('b', m[3]);
    else if (m[4]) push('b', m[4]);
    else if (m[5]) push('i', m[5]);
    else if (m[6]) push('code', m[6]);
    at = m.index + m[0].length;
  }
  push('text', s.slice(at));
  return out;
}

const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => parseInline(c.trim()));
const isTableSep = line => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

/** Corpo em markdown → lista de blocos. */
export function parseMarkdown(src) {
  const lines = stripFrontmatter(src).body.split(/\r?\n/);
  return parseLines(lines);
}

function parseLines(lines) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { i++; continue; }
    const callout = /^<(Warning|DeepDive)\b[^>]*>(.*)$/.exec(t);
    if (callout) {
      const name = callout[1];
      const inner = callout[2] ? [callout[2]] : [];
      i++;
      while (i < lines.length && !new RegExp(`^</${name}>`).test(lines[i].trim())) inner.push(lines[i++]);
      i++;
      blocks.push({type: 'callout', kind: name === 'Warning' ? 'warning' : 'deepdive', blocks: parseLines(inner)});
      continue;
    }
    if (/^<\/?[A-Za-z]/.test(t)) { // outro componente/HTML em bloco: descarta a linha
      if (/^<(script|style)\b/i.test(t)) { while (i < lines.length && !/<\/(script|style)>/i.test(lines[i])) i++; }
      i++; continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(t);
    if (h) { blocks.push({type: 'heading', level: Math.min(3, h[1].length), inline: parseInline(h[2])}); i++; continue; }
    if (/^(-{3,}|\*{3,})$/.test(t)) { blocks.push({type: 'hr'}); i++; continue; }
    if (t.startsWith('>')) {
      const ql = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) ql.push(parseInline(lines[i++].trim().replace(/^>\s?/, '')));
      blocks.push({type: 'quote', lines: ql});
      continue;
    }
    if (t.startsWith('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(t);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      blocks.push({type: 'table', head, rows});
      continue;
    }
    const li = /^([-*+]|\d+[.)])\s+(.*)$/.exec(t);
    if (li) {
      const ordered = /\d/.test(li[1]);
      const items = [];
      while (i < lines.length) {
        const m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (!m) break;
        items.push(parseInline(m[2]));
        i++;
      }
      blocks.push({type: 'list', ordered, items});
      continue;
    }
    const para = [];
    while (i < lines.length) {
      const l = lines[i].trim();
      if (!l || /^(#{1,6}\s|>|\||<|([-*+]|\d+[.)])\s|-{3,}$)/.test(l)) break;
      para.push(l);
      i++;
    }
    if (para.length) blocks.push({type: 'para', inline: parseInline(para.join(' '))});
    else i++;
  }
  return blocks;
}
