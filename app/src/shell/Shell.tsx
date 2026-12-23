import {useEffect, useState, type ReactNode} from 'react';
import {BookMarked, BookOpen, ChevronRight, GraduationCap, Cloud, Home, Layers, Library, LogOut, Menu, Moon, Music, PenLine, RefreshCw, Settings as Gear, Sun, Video, type LucideIcon} from 'lucide-react';

export const ROUTES = ['inicio', 'estudar', 'livros', 'videos', 'musicas', 'licoes', 'preparar', 'revisar', 'biblioteca', 'ajustes', 'importar'] as const;
export type Route = (typeof ROUTES)[number];

/** `#/revisar/<baralho>` → rota "revisar" com parâmetro "<baralho>". */
export function parseRoute(hash: string): {route: Route; param?: string} {
  const [name, param] = hash.replace(/^#\/?/, '').split('/') as [Route, string | undefined];
  return {route: (ROUTES as readonly string[]).includes(name) ? name : 'inicio', param: param ? decodeURIComponent(param) : undefined};
}

export const currentRoute = (hash: string): Route => parseRoute(hash).route;

export function useRoute(): {route: Route; param?: string} {
  const [state, setState] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const on = () => setState(parseRoute(location.hash));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return state;
}

interface Item {route: Route; label: string; Icon: LucideIcon}
const HOME: Item = {route: 'inicio', label: 'Início', Icon: Home};
const STAGES: Item[] = [
  {route: 'estudar', label: 'Textos', Icon: BookOpen},
  {route: 'livros', label: 'Livros', Icon: BookMarked},
  {route: 'videos', label: 'Vídeos', Icon: Video},
  {route: 'musicas', label: 'Music', Icon: Music},
  {route: 'licoes', label: 'Lessons', Icon: GraduationCap},
  {route: 'preparar', label: 'Preparar', Icon: PenLine},
  {route: 'revisar', label: 'Revisar', Icon: RefreshCw}
];
const OTHERS: Item[] = [
  {route: 'biblioteca', label: 'Biblioteca', Icon: Library},
  {route: 'ajustes', label: 'Ajustes', Icon: Gear}
];

const HEADINGS: Record<Route, [string, string]> = {
  inicio: ['Seu inglês, em perspectiva.', 'Cada card conta. Veja o caminho percorrido e escolha o próximo passo.'],
  estudar: ['Estudar textos', 'Leia grifando o que você ainda não domina.'],
  livros: ['Livros', 'Leia seus livros grifando o que você ainda não domina.'],
  videos: ['Estudar vídeos', 'Assista com a legenda em texto, grifando o que você ainda não domina.'],
  musicas: ['Music', 'Treine o ouvido completando a letra das músicas de que você gosta.'],
  licoes: ['Lessons', 'Phrasal verbs e expressões dos seus textos e vídeos, explicados sentido por sentido.'],
  preparar: ['Preparar', 'Transforme o que você grifou em cards com frase, IPA, pronúncia e áudio.'],
  revisar: ['Revisar', 'Responda cada card pelo esforço que precisou para lembrar.'],
  biblioteca: ['Biblioteca', 'Todos os seus cards: busque, corrija e organize.'],
  ajustes: ['Ajustes', 'Conta, limites de estudo, voz e backup.'],
  importar: ['Importar do Obsidian', 'Traga seus cards e áudios sem duplicar nada.']
};

const navRoute = (route: Route): Route => (route === 'importar' ? 'ajustes' : route);

export function Shell(props: {
  route: Route; email: string; dark: boolean; onToggleTheme: () => void; onSignOut: () => void;
  status: ReactNode; children: ReactNode;
}) {
  const {route, email, dark, onToggleTheme, onSignOut, status, children} = props;
  const [open, setOpen] = useState(false);
  const [title, subtitle] = HEADINGS[route];
  const here = navRoute(route);
  useEffect(() => setOpen(false), [route]);

  const link = ({route: to, label, Icon}: Item) => (
    <a key={to} href={`#/${to}`} aria-current={here === to ? 'page' : undefined} className={here === to ? 'selected' : undefined}>
      <Icon size={19} aria-hidden="true" />{label}
    </a>
  );

  return (
    <div className={'app' + (open ? ' menu-open' : '')}>
      <aside className="sidebar" id="navegacao">
        <a className="brand" href="#/inicio" aria-label="Titan English">
          <span className="brand-mark"><BookOpen size={25} aria-hidden="true" /></span>
          <span className="wordmark"><span>Titan</span><span>English</span></span>
        </a>
        <nav aria-label="Navegação principal">
          {link(HOME)}
          <p className="nav-label"><Layers size={13} aria-hidden="true" /><span>Etapas</span></p>
          {STAGES.map(link)}
          <p className="nav-label"><span>Mais</span></p>
          {OTHERS.map(link)}
        </nav>
        <div className="side-bottom">
          <Cloud size={20} aria-hidden="true" />
          <div><strong>Seus estudos na nuvem</strong>{status}</div>
        </div>
      </aside>
      {open && <button className="backdrop" aria-label="Fechar menu" onClick={() => setOpen(false)} />}
      <div className="workspace">
        <header>
          <button className="icon" aria-controls="navegacao" aria-expanded={open} aria-label={open ? 'Recolher menu' : 'Abrir menu'} onClick={() => setOpen(!open)}><Menu size={20} /></button>
          <div className="crumb">Meu espaço <ChevronRight size={14} aria-hidden="true" /> {here === 'inicio' ? 'Início' : HEADINGS[here][0]}</div>
          <div className="account">
            <button className="icon" aria-label={dark ? 'Mudar para tema claro' : 'Mudar para tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'} onClick={onToggleTheme}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <span className="avatar" aria-hidden="true">{(email || 'T')[0].toUpperCase()}</span>
            <span className="account-email">{email}</span>
            <button className="icon" aria-label="Sair" onClick={onSignOut}><LogOut size={18} /></button>
          </div>
        </header>
        <main data-page={route}>
          <div className="page-heading"><h1>{title}</h1><p>{subtitle}</p></div>
          {children}
        </main>
      </div>
    </div>
  );
}

export function Soon() {
  return <p className="muted">Chega na etapa 3.</p>;
}
