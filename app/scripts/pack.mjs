// Gera um único arquivo de importação a partir das notas e dos áudios do Obsidian. Só lê.
// Uso: node scripts/pack.mjs "<pasta das notas>" "<pasta raiz dos áudios>" "<arquivo de saída.json>"
import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {planImport, MAX_AUDIO_BYTES} from '../src/data/importer-plan.mjs';
import {scheduleFromObsidian} from '../src/domain/obsidian.mjs';
import {buildBackupJson} from '../src/data/backup-format.mjs';

const [notesDir, audioDir, out] = process.argv.slice(2);
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.md$/i.test(n)) files.push({name: n, text: readFileSync(p, 'utf8')});
  }
})(notesDir);

// Índice dos áudios por nome (só lista as pastas; o conteúdo é lido apenas dos citados).
const audioPaths = new Map();
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (/\.(mp3|m4a|wav|ogg)$/i.test(n) && !audioPaths.has(n)) audioPaths.set(n, {p, size: st.size});
  }
})(audioDir);

const plan = await planImport(files, new Map([...audioPaths].map(([k, v]) => [k, v.size])), new Set());
const now = Date.now();
const cards = [], audio = [];
for (const c of plan.toCreate) {
  const entry = c.audioRef ? audioPaths.get(c.audioRef) : null;
  cards.push({
    id: c.id, expression: c.expression, front: c.front, back: c.back, pronunciation: c.pronunciation, ipa: c.ipa, notes: c.notes,
    source: c.noteName, audio: !!entry, deleted: false, createdAt: now, updatedAt: now,
    ...(c.schedule ? {srs: scheduleFromObsidian(c.schedule)} : {})
  });
  if (entry) audio.push({id: c.id, mp3: readFileSync(entry.p).toString('base64')});
}
writeFileSync(out, buildBackupJson({cards, reviews: [], audio}, now, 'import'));
console.log({
  notas: files.length, audiosNaPasta: audioPaths.size, cards: cards.length, comData: plan.withSchedule, comAudio: audio.length,
  audioNaoEncontrado: plan.missingAudio.length, audioGrande: plan.bigAudio.length, naoReconhecidos: plan.skipped.length,
  arquivoMB: Math.round(statSync(out).size / 1048576 * 10) / 10, limiteAudioKB: MAX_AUDIO_BYTES / 1024
});
