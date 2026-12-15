// Só lê: roda o leitor nas notas e mostra os números. Uso: node scripts/dry-run.mjs "<pasta das notas>"
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {planImport} from '../src/data/importer-plan.mjs';

const root = process.argv[2];
const files = [], audio = new Map();
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.md$/i.test(name)) files.push({name, text: readFileSync(p, 'utf8')});
    else if (/\.(mp3|m4a|wav|ogg)$/i.test(name)) audio.set(name, st.size);
  }
})(root);
const plan = await planImport(files, audio, new Set());
console.log({notas: files.length, audiosNaPasta: audio.size, aCriar: plan.toCreate.length, comData: plan.withSchedule,
  semAudioNaPasta: plan.missingAudio.length, audioGrande: plan.bigAudio.length, naoReconhecidos: plan.skipped.length, notasSemCards: plan.notesWithoutCards});
for (const s of plan.skipped.slice(0, 15)) console.log(' -', s.note, 'linha', s.line, s.reason);
