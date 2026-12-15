import {useEffect, useState, type ReactNode} from 'react';

export const ROUTES = ['estudar', 'preparar', 'revisar', 'biblioteca', 'ajustes', 'importar'] as const;
export type Route = (typeof ROUTES)[number];

export function currentRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '') as Route;
  return (ROUTES as readonly string[]).includes(name) ? name : 'revisar';
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => currentRoute(location.hash));
  useEffect(() => {
    const on = () => setRoute(currentRoute(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

const STAGES: {route: Route; n: number; label: string}[] = [
  {route: 'estudar', n: 1, label: 'Estudar'},
  {route: 'preparar', n: 2, label: 'Preparar'},
  {route: 'revisar', n: 3, label: 'Revisar'}
];

export function Shell({route, status, children}: {route: Route; status?: ReactNode; children: ReactNode}) {
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/revisar">Titan English</a>
        <nav aria-label="Etapas">
          <ol className="stages">
            {STAGES.map(s => (
              <li key={s.route}>
                <a href={`#/${s.route}`} aria-current={route === s.route ? 'page' : undefined}>
                  <span className="n">{s.n}</span>{s.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="side">
          {status}
          <a href="#/biblioteca" aria-current={route === 'biblioteca' ? 'page' : undefined}>Biblioteca</a>
          <a href="#/ajustes" aria-current={route === 'ajustes' || route === 'importar' ? 'page' : undefined}>Ajustes</a>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}

export function Soon({title}: {title: string}) {
  return (<><h1>{title}</h1><p className="muted">Chega na etapa 3.</p></>);
}
