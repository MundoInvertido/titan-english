// Leitor das notas de cards do Obsidian (formatos "?" e "%?%") e conversão do agendamento antigo.
// Observação: os intervalos futuros podem diferir um pouco dos que o Obsidian daria, porque o
// agendamento passa a ser feito pelo FSRS e a dificuldade é estimada a partir da facilidade antiga.

const AUDIO = /!\[\[([^\]]+)\]\]/g;
const SR = /<!--SR:!(\d{4}-\d{2}-\d{2}),(\d+),(\d+)/;
const MARKER = /🔡|🔹|🔤|Pronúncia|Dicas:|IPA/;
const IPA_LINE = /^\s*`?\/[^/].*\/`?\s*$/;

const isBlank = line => line.trim() === '';
const isRule = line => /^\s*---+\s*$/.test(line);
const isHeading = line => /^\s*#{1,6}\s/.test(line);
const isSeparator = line => line.trim() === '?';
const isInlineSeparator = line => /\]\]\s*\?\s*$/.test(line);
const isInlineCloze = line => line.trim() === '%?%';

function clean(line) {
  return line
    .replace(AUDIO, '')
    .replace(/^\s*(?:>\s*)+/, '')
    .replace(/^\s*[-*]\s+/, '')
    .replace(/\s+$/, '')
    .trim();
}

function audioOf(lines) {
  for (const line of lines) {
    const found = [...line.matchAll(AUDIO)].map(m => m[1]).find(name => /\.(mp3|m4a|wav|ogg)$/i.test(name));
    if (found) return found.split('/').pop();
  }
  return null;
}

function calloutHeader(line) { return /^\s*>\s*\[!.*\]/.test(line); }

function collectFront(lines, from) {
  const out = [];
  for (let i = from; i >= 0; i--) {
    const line = lines[i];
    if (isBlank(line) || isRule(line) || isHeading(line) || SR.test(line) || calloutHeader(line)) break;
    if (isSeparator(line) || isInlineCloze(line)) break;
    if (/^\s*[*-]\s+\*\*Frase:\*\*/.test(line)) break;
    out.unshift(line);
  }
  return out;
}

export function firstBold(text) {
  const match = /\*\*([^*]+)\*\*/.exec(text);
  return match ? match[1].trim() : null;
}

function collectBack(lines, from) {
  const back = [];
  let i = from;
  while (i < lines.length && isBlank(lines[i])) i++;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line) || isRule(line) || SR.test(line) || MARKER.test(line) || isSeparator(line)) break;
    if (/!\[\[/.test(line) && !clean(line)) break;
    back.push(line);
    i++;
  }
  return {back, next: i};
}

function collectTail(lines, from) {
  const tail = [];
  let i = from, sawMarker = false, sawIpa = false, blanks = 0, schedule = null;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const sr = SR.exec(line);
    if (sr) { schedule = {due: sr[1], intervalDays: Number(sr[2]), ease: Number(sr[3])}; i++; break; }
    // "?" solto colado ao comentário de agendamento: sobra de edição, não é um novo card.
    if (isSeparator(line) && i + 1 < lines.length && SR.test(lines[i + 1])) continue;
    if (isRule(line) || isSeparator(line) || isInlineCloze(line)) break;
    if (/^\s*!\[\[[^\]]+\]\]\s*$/.test(line)) break;
    if (isBlank(line)) {
      blanks++;
      if (sawIpa || !sawMarker || blanks > 2) {
        // pode haver um comentário de agendamento logo depois de uma linha em branco
        let j = i + 1;
        while (j < lines.length && isBlank(lines[j])) j++;
        const m = j < lines.length ? SR.exec(lines[j]) : null;
        if (m && (sawIpa || sawMarker || tail.length === 0)) { schedule = {due: m[1], intervalDays: Number(m[2]), ease: Number(m[3])}; i = j + 1; }
        break;
      }
      continue;
    }
    blanks = 0;
    if (MARKER.test(line)) sawMarker = true;
    if (sawMarker && IPA_LINE.test(line)) sawIpa = true;
    tail.push(line);
  }
  return {tail, schedule, next: i};
}

function splitTail(tail) {
  const pron = [], notes = [];
  let ipa = '', mode = null;
  for (const raw of tail) {
    const line = raw.trim();
    if (IPA_LINE.test(raw) || /^\*{0,3}\s*🔤/.test(line) && /\/.+\//.test(line)) {
      ipa = (line.match(/\/[^/].*\//) || [''])[0].trim();
      mode = 'ipa';
      continue;
    }
    if (/🔤|IPA/.test(line) && !/\/.+\//.test(line)) { mode = 'ipa'; continue; }
    if (/🔡|Pronúncia/.test(line)) { mode = 'pron'; const rest = clean(line.replace(/^[*\s-]*\**🔡[^:]*:\**/, '').replace(/\*+/g, '')); if (rest && !/Pronúncia/.test(rest)) pron.push(rest); continue; }
    if (/🔹|Dicas:/.test(line)) { mode = 'notes'; continue; }
    const text = clean(raw);
    if (!text) continue;
    if (mode === 'pron') pron.push(text);
    else if (mode === 'notes') notes.push(text);
  }
  return {pronunciation: pron.join('\n'), notes: notes.join('\n'), ipa};
}

export function parseNote(text, noteName) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const cards = [], skipped = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cloze = isInlineCloze(line);
    const inline = !cloze && !isSeparator(line) && isInlineSeparator(line);
    if (!(cloze || inline || isSeparator(line))) continue;

    const frontLines = collectFront(lines, inline ? i : i - 1);
    // No formato em linha, o "?" vem colado ao áudio, no fim da última linha da frase.
    if (inline && frontLines.length) frontLines[frontLines.length - 1] = frontLines[frontLines.length - 1].replace(/\?\s*$/, '');
    const front = frontLines.map(clean).filter(Boolean).join('\n');
    const {back, next} = collectBack(lines, i + 1);
    const backText = back.map(clean).filter(Boolean).join('\n');
    const lineNo = i + 1;
    if (!front) { skipped.push({line: lineNo, reason: 'Separador sem frase acima.'}); continue; }
    if (!backText) { skipped.push({line: lineNo, reason: 'Separador sem tradução abaixo.'}); continue; }
    const {tail, schedule, next: end} = collectTail(lines, next);
    const extra = splitTail(tail);
    cards.push({
      front, back: backText, expression: firstBold(front),
      pronunciation: extra.pronunciation, ipa: extra.ipa, notes: extra.notes,
      audioRef: audioOf(frontLines), schedule, noteName, line: lineNo
    });
    i = Math.max(i, end - 1);
  }
  return {cards, skipped};
}

const normalize = s => s.toLowerCase().replace(/\s+/g, ' ').trim();

export async function cardKey(noteName, front, back) {
  const data = new TextEncoder().encode([noteName, front, back].map(normalize).join('\u0001'));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

export function scheduleFromObsidian({due, intervalDays, ease}) {
  const DAY = 86400000;
  const dueDate = new Date(`${due}T07:00:00.000Z`); // 04:00 em São Paulo
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const interval = Math.max(1, intervalDays);
  return {
    algorithm: 'fsrs', engine: 'ts-fsrs', reviewId: 'obsidian-import',
    due: dueDate.toISOString(),
    stability: interval,
    difficulty: Math.round(clamp(10 - (ease - 130) / 220 * 9, 1, 10) * 100) / 100,
    elapsed_days: interval, scheduled_days: interval,
    learning_steps: 0, reps: 1, lapses: 0, state: 2,
    last_review: new Date(dueDate.getTime() - interval * DAY).toISOString()
  };
}
