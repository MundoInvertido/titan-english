import {useState} from 'react';
import {audioIndex, makePlan, readNotes, runImport, type ImportPlan, type NoteFile} from '../data/importer';
import type {Card} from '../data/cards';

export function ImportScreen({cards}: {cards: Card[]}) {
  const [notes, setNotes] = useState<NoteFile[] | null>(null);
  const [audio, setAudio] = useState<Map<string, File>>(new Map());
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function prepare(n: NoteFile[] | null, a: Map<string, File>) {
    if (!n) return;
    setPlan(await makePlan(n, a, new Set(cards.map(c => c.id))));
  }

  async function go() {
    if (!plan) return;
    setBusy(true); setMessage('');
    try {
      await runImport(plan, audio, (d, t) => setProgress([d, t]));
      setMessage(`Pronto: ${plan.toCreate.length} cards importados.`);
      setPlan(null); setNotes(null);
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); setProgress(null); }
  }

  return (
    <>
      <h1>Importar do Obsidian</h1>
      <p className="muted">Os arquivos são apenas lidos. Importar de novo não duplica nada.</p>

      <label className="field">Pasta das notas
        <input type="file" multiple {...{webkitdirectory: ''}} onChange={async e => { const n = await readNotes(e.target.files!); setNotes(n); await prepare(n, audio); }} />
      </label>
      <label className="field">Pasta dos áudios
        <input type="file" multiple {...{webkitdirectory: ''}} onChange={async e => { const a = audioIndex(e.target.files!); setAudio(a); await prepare(notes, a); }} />
      </label>

      {plan && (
        <>
          <h2>Prévia</h2>
          <div className="stat"><span>Cards a criar</span><span>{plan.toCreate.length}</span></div>
          <div className="stat"><span>Com data de revisão</span><span>{plan.withSchedule}</span></div>
          <div className="stat"><span>Já existem</span><span>{plan.alreadyThere}</span></div>
          <div className="stat"><span>Áudios citados e não encontrados</span><span>{plan.missingAudio.length}</span></div>
          <div className="stat"><span>Áudios grandes demais</span><span>{plan.bigAudio.length}</span></div>
          <div className="stat"><span>Notas sem cards (textos, etapa 3)</span><span>{plan.notesWithoutCards}</span></div>
          <div className="stat"><span>Trechos não reconhecidos</span><span>{plan.skipped.length}</span></div>
          {plan.skipped.length > 0 && (
            <details><summary>Ver não reconhecidos</summary>
              <ul>{plan.skipped.map((s, i) => <li key={i}>{s.note}, linha {s.line}: {s.reason}</li>)}</ul>
            </details>
          )}
          <div className="row" style={{marginTop: 24}}>
            <button className="btn primary" disabled={busy || !plan.toCreate.length} onClick={go}>Importar {plan.toCreate.length} cards</button>
          </div>
        </>
      )}
      {progress && <progress max={progress[1]} value={progress[0]} />}
      {message && <p className="notice" role="status">{message}</p>}
    </>
  );
}
