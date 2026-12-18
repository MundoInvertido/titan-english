// Legenda do YouTube: link, faixa, json3 e transcrição colada (puro, testável).

const CLOCK = String.raw`(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d+))?`;

const seconds = (h, m, s, ms) => Number(h || 0) * 3600 + Number(m) * 60 + Number(s) + Number('0.' + (ms || 0));
const tidy = lines => lines.join(' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** SRT, VTT ou o texto de "Mostrar transcrição" do YouTube. */
export function parseCaptions(text) {
  const lines = String(text).split(/\r?\n/).map(l => l.trim());
  const cue = new RegExp(`^${CLOCK}\\s*-->\\s*${CLOCK}`);
  const result = [];
  if (lines.some(l => cue.test(l))) {
    for (let i = 0; i < lines.length; i++) {
      const m = cue.exec(lines[i]);
      if (!m) continue;
      const body = [];
      while (lines[++i]) body.push(lines[i]);
      result.push({ start: seconds(...m.slice(1, 5)), end: seconds(...m.slice(5, 9)), text: tidy(body) });
    }
  } else {
    const stamp = new RegExp(`^${CLOCK}(?:\\s+(.*))?$`);
    for (const line of lines) {
      const m = stamp.exec(line);
      if (m) result.push({ start: seconds(...m.slice(1, 5)), end: null, lines: [m[5] || ''] });
      else if (line && result.length) result.at(-1).lines.push(line);
    }
    return result.map((r, i) => ({ start: r.start, end: result[i + 1]?.start ?? null, text: tidy(r.lines) })).filter(r => r.text);
  }
  return result.filter(r => r.text);
}

/** Id de 11 caracteres de um link do YouTube, ou null. */
export function youtubeId(url) {
  try {
    const u = new URL(String(url).trim());
    const host = u.hostname.replace(/^(www|m)\./, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (host === 'youtube.com') id = u.searchParams.get('v') || /^\/(?:shorts|live|embed)\/([^/]+)/.exec(u.pathname)?.[1];
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  } catch {
    return null;
  }
}

const isEnglish = t => /^en(-|$)/i.test(t?.languageCode || '');

/** Legenda manual em inglês antes da automática (kind 'asr'); null sem inglês. */
export function pickTrack(tracks) {
  const en = (tracks || []).filter(isEnglish);
  const t = en.find(x => x.kind !== 'asr') || en[0];
  return t ? {baseUrl: t.baseUrl, lang: t.languageCode, kind: t.kind === 'asr' ? 'asr' : 'manual'} : null;
}

/** Eventos do formato json3 viram linhas {start (s), text}, sem vazias nem repetição da anterior. */
export function json3ToLines(json) {
  const out = [];
  for (const e of json?.events || []) {
    const text = (e.segs || []).map(s => s.utf8 || '').join('').replace(/\s+/g, ' ').trim();
    if (!text || text === out.at(-1)?.text) continue;
    out.push({start: (e.tStartMs || 0) / 1000, text});
  }
  return out;
}
