// Plano de importação (função pura): decide o que criar, o que já existe e o que falta.
import {parseNote, cardKey} from '../domain/obsidian.mjs';

export const MAX_AUDIO_BYTES = 700 * 1024;

export async function planImport(files, audioFiles, existingKeys) {
  const toCreate = [], skipped = [], missingAudio = [], bigAudio = [];
  let alreadyThere = 0, notesWithoutCards = 0;
  const seen = new Set();
  for (const file of files) {
    const noteName = file.name.replace(/\.md$/i, '');
    const {cards, skipped: bad} = parseNote(file.text, noteName);
    if (!cards.length) notesWithoutCards++;
    for (const s of bad) skipped.push({note: noteName, ...s});
    for (const c of cards) {
      const id = await cardKey(noteName, c.front, c.back);
      if (seen.has(id)) continue; // mesma frase e tradução repetidas na mesma nota
      seen.add(id);
      if (existingKeys.has(id)) { alreadyThere++; continue; }
      const audioSize = c.audioRef ? audioFiles.get(c.audioRef) : undefined;
      let audioRef = c.audioRef;
      if (c.audioRef && audioSize === undefined) { missingAudio.push(c.audioRef); audioRef = null; }
      else if (c.audioRef && audioSize > MAX_AUDIO_BYTES) { bigAudio.push(c.audioRef); audioRef = null; }
      toCreate.push({...c, id, audioRef});
    }
  }
  return {
    toCreate, alreadyThere, missingAudio, bigAudio, skipped, notesWithoutCards,
    withSchedule: toCreate.filter(c => c.schedule).length
  };
}
