import {useEffect, useState, type ReactNode} from 'react';
import {waitForPendingWrites} from 'firebase/firestore';
import type {User} from 'firebase/auth';
import {db, logOut, signIn, watchUser} from '../firebase';

export async function confirmSignOut(): Promise<void> {
  const settled = await Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>(resolve => setTimeout(() => resolve(false), 1500))
  ]);
  if (!settled && !confirm('Há alterações deste aparelho que ainda não foram enviadas. Se sair agora, elas podem ser perdidas. Sair mesmo assim?')) return;
  await logOut();
}

export function AuthGate({children}: {children: (user: User) => ReactNode}) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState('');
  useEffect(() => watchUser(setUser), []);

  if (user === undefined) return <main><p className="muted">Carregando…</p></main>;
  if (!user) {
    return (
      <div className="auth-shell">
        <main className="card">
          <h1>Titan English</h1>
          <p className="muted">Entre com a sua conta Google para estudar.</p>
          <button className="btn primary" onClick={() => signIn().catch(e => setError(e.message))}>Entrar com Google</button>
          {error && <p className="notice" role="alert">{error}</p>}
        </main>
      </div>
    );
  }
  return <>{children(user)}</>;
}
