import {doc, writeBatch} from 'firebase/firestore';
import {db} from '../firebase';
import {cardsCol, audioDoc} from './cards';
import {planImport} from './importer-plan.mjs';
import {scheduleFromObsidian} from '../domain/obsidian.mjs';

export interface ImportPlan {
  toCreate: {id: string; front: string; back: string; expression: string | null; pronunciation: string; ipa: string; notes: string; audioRef: string | null; noteName: string; schedule: {due: string; intervalDays: number; ease: number} | null}[];
  alreadyThere: number; missingAudio: string[]; bigAudio: string[]; withSchedule: number; notesWithoutCards: number;
  skipped: {note: string; line: number; reason: string}[];
}

export type NoteFile = {name: string; text: string};

export async function readNotes(list: FileList): Promise<NoteFile[]> {
  const files = [...list].filter(f => /\.md$/i.test(f.name));
  return Promise.all(files.map(async f => ({name: f.name, text: await f.text()})));
}

export function audioIndex(list: FileList): Map<string, File> {
  const map = new Map<string, File>();
  for (const f of list) if (/\.(mp3|m4a|wav|ogg)$/i.test(f.name)) map.set(f.name, f);
  return map;
}

export const makePlan = (notes: NoteFile[], audio: Map<string, File>, existing: Set<string>): Promise<ImportPlan> =>
  planImport(notes, new Map([...audio].map(([k, f]) => [k, f.size])), existing);

const toBase64 = async (file: File): Promise<string> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

export async function runImport(plan: ImportPlan, audio: Map<string, File>, onProgress: (done: number, total: number) => void): Promise<void> {
  const now = Date.now();
  const total = plan.toCreate.length;
  let done = 0;
  // Cada card usa até 2 operações (card + áudio); lotes de até 200 cards ficam abaixo do limite de 500.
  for (let i = 0; i < total; i += 100) {
    const batch = writeBatch(db);
    for (const c of plan.toCreate.slice(i, i + 100)) {
      const file = c.audioRef ? audio.get(c.audioRef) : undefined;
      batch.set(doc(cardsCol(), c.id), {
        expression: c.expression, front: c.front, back: c.back, pronunciation: c.pronunciation, ipa: c.ipa, notes: c.notes,
        source: c.noteName, audio: !!file, deleted: false, createdAt: now, updatedAt: now,
        ...(c.schedule ? {srs: scheduleFromObsidian(c.schedule)} : {})
      });
      if (file) batch.set(audioDoc(c.id), {mp3: await toBase64(file)});
    }
    await batch.commit();
    done = Math.min(total, i + 100);
    onProgress(done, total);
  }
}
