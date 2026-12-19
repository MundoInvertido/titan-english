import {useRef, useState} from 'react';
import type {User} from 'firebase/auth';
import {doc, setDoc} from 'firebase/firestore';
import {cardsCol, saveSettings, type Card, type Settings as SettingsData} from '../data/cards';
import {downloadBackup, readBackup, restoreBackup} from '../data/backup';
import {confirmSignOut} from '../auth/AuthGate';
import {today} from '../domain/voice.mjs';

export function SettingsScreen({user, settings, cards}: {user: User; settings: SettingsData; cards: Card[]}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const alive = cards.filter(c => !c.deleted).length;

  const run = async (fn: () => Promise<string>) => {
    setBusy(true); setMessage('');
    try { setMessage(await fn()); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
  };

  const restore = (f: File) => run(async () => {
    const data = await readBackup(f);
    const imp = data.mode === 'import';
    if (!confirm(imp ? `Importar até ${data.cards.length} cards e ${data.audio.length} áudios? Cards que já existem não são alterados.` : `Restaurar ${data.cards.length} cards, ${data.reviews.length} revisões e ${data.audio.length} áudios? Os dados atuais com os mesmos ids serão substituídos.`)) return 'Cancelado.';
    await restoreBackup(data, (d, t) => setMessage(`Restaurando… ${d} de ${t}`));
    return imp ? 'Importação concluída.' : 'Backup restaurado.';
  });

  const voice = settings.voiceUsage.day === today(Date.now()) ? settings.voiceUsage.counts.firebase ?? 0 : 0;

  return (
    <>

      <h2>Conta</h2>
      <div className="stat"><span>Conectado como</span><span>{user.displayName ?? user.email}</span></div>
      <div className="row" style={{marginTop: 12}}><button className="btn quiet" onClick={() => confirmSignOut()}>Sair</button></div>

      <h2>Seus cards</h2>
      <div className="stat"><span>Cards ativos</span><span>{alive}</span></div>
      <div className="row" style={{marginTop: 12}}><a className="btn" href="#/importar">Importar do Obsidian</a></div>

      {import.meta.env.DEV && (
        <div className="row" style={{marginTop: 12}}>
          <button className="btn quiet" onClick={async () => {
            const now = Date.now();
            const samples = [
              ['demands in', 'The **demands in** the new project are quite challenging.', 'As **demandas no** novo projeto são bastante desafiadoras.'],
              ['savor', 'Take your time and **savor** the moment.', 'Aproveite o tempo e **saboreie** o momento.'],
              ['sound judgments', 'She is known for her **sound judgments** at work.', 'Ela é conhecida por seus **julgamentos sensatos** no trabalho.']
            ];
            for (const [i, [expression, front, back]] of samples.entries())
              await setDoc(doc(cardsCol(), `teste_${i}`), {expression, front, back, pronunciation: '', ipa: '', notes: '', source: 'teste', audio: false, deleted: false, createdAt: now, updatedAt: now});
          }}>Adicionar cards de teste (só em desenvolvimento)</button>
        </div>
      )}

      <h2>Revisão</h2>
      <label className="field">Cards novos por dia
        <input type="number" min={0} max={1000} value={settings.newLimit} onChange={e => saveSettings({newLimit: Number(e.target.value)})} />
      </label>
      <label className="field">Revisões por dia
        <input type="number" min={0} max={10000} value={settings.reviewLimit} onChange={e => saveSettings({reviewLimit: Number(e.target.value)})} />
      </label>
      <label className="field">Tema
        <select value={settings.theme} onChange={e => saveSettings({theme: e.target.value as SettingsData['theme']})}>
          <option value="system">Do aparelho</option><option value="light">Claro</option><option value="dark">Escuro</option>
        </select>
      </label>
      <label className="row muted" style={{gap: 6}}>
        <input type="checkbox" checked={settings.autoPlay} onChange={e => saveSettings({autoPlay: e.target.checked})} /> Tocar o áudio sozinho ao abrir cada card
      </label>
      <label className="row muted" style={{gap: 6}}>
        <input type="checkbox" checked={settings.speechCheer} onChange={e => saveSettings({speechCheer: e.target.checked})} /> Som e vibração ao acertar a fala (90% ou mais)
      </label>
      <div className="stat"><span>Voz do Gemini hoje</span><span>{voice} de 10</span></div>

      <h2>Backup</h2>
      <p className="muted">O plano gratuito não faz cópia automática. Baixe um arquivo de tempos em tempos.</p>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={() => run(async () => { const n = await downloadBackup(); return `Backup baixado: ${n.cards} cards, ${n.reviews} revisões, ${n.audio} áudios.`; })}>Baixar backup</button>
        <button className="btn" disabled={busy} onClick={() => file.current?.click()}>Restaurar backup ou importar arquivo</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(f); }} />
      </div>
      <p className="muted">Último backup: {settings.lastBackupAt ? new Date(settings.lastBackupAt).toLocaleDateString('pt-BR') : 'nunca'}.</p>
      {message && <p className="notice" role="status">{message}</p>}
    </>
  );
}
