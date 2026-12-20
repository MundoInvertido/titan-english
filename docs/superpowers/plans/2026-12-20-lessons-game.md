# Plano — Lessons, modo de jogo

Spec: `docs/superpowers/specs/2026-12-20-lessons-game-design.md`. Execução nesta conversa, sem subagentes, testes primeiro.

## Tarefa 1 — Domínio (`app/src/domain/lesson-game.mjs`, testes em `app/tests/lesson-game.test.mjs`)
- `XP = {step: 10, finish: 10, perfect: 20}` e `GOALS = [10, 20, 30, 50]`, com `DEFAULT_GOAL = 30`.
- `sessionXp(right, total)`: devolve 0 se `total` for 0. Senão, `right*10 + 10`, mais 20 quando `right === total` e `total >= 3`.
- `goalProgress(days, today, goal)`: devolve `{xp, goal, done, ratio}`.
- `streakDays(dayList, today)`: conta os dias seguidos a partir de hoje (ou de ontem, se hoje ainda está vazio). `dashboardStats` passa a aceitar `extraDays` e usa essa função.
- `pathView(lessons, start)`: recebe a lista ordenada com `status` e devolve os nós com `state` ('done' | 'current' | 'open' | 'locked'), seguindo as regras da spec.
- `flattenTrack(track)`: devolve a lista em ordem, com o grupo de cada lição.
- Commit.

## Tarefa 2 — Dados (`app/src/data/lesson-stats.ts`)
- `watchLessonStats(cb)` e o tipo `LessonStats {xp, days, goal, start}`.
- `addLessonXp(points, day)`: faz `setDoc` com merge e `increment` em `xp` e em `days.<day>`.
- `setLessonGoal(goal)` e `setTrackStart(track, index)`.
- `main.tsx` assina esse documento e passa `lessonStats` para Home, Lessons e LessonPage, e `dayStartHour` dos Ajustes.
- Commit.

## Tarefa 3 — Telas
- **Lista (`Lessons.tsx`):** painel de jogo no topo, com meta do dia (barra), ofensiva, nível e escolha da meta. Nas trilhas `levels` e `irregular`, o caminho (`LessonPath`) entra no lugar da lista.
- **Sessão (`LessonPractice.tsx`):** som, tremor, "+10 XP" e frase de sequência. Na tela final: XP, estatísticas, meta, ofensiva e confete. O XP é gravado no fim pelo `onDone` (LessonPage chama `addLessonXp`).
- **Início (`Home.tsx`):** Constância com os dias de lição e o texto de ajuda novo.
- **Sons:** `screens/music-sfx.ts` é reaproveitado como está.
- **CSS:** `.lesson-game`, `.lesson-path` e as classes dos nós, com variáveis do tema. Reaproveita `.music-xp`, `.music-xp-bar`, `.music-stats`, `.music-confetti`, `.music-toast` e `.music-combo`, e respeita `prefers-reduced-motion`.
- Commit.

## Tarefa 4 — Verificação
- `npm test` e `npx.cmd tsc --noEmit`.
- Navegador em localhost:5173 com login:
  - caminho, trava e "Começar daqui";
  - uma sessão até o fim, conferindo XP, meta e ofensiva no Início;
  - a tela de 375×812.

## Tarefa 5 — Publicar
- `npx.cmd vite build` e o deploy do hosting.
- Push pela aba do Terminal.
- Handoff §5, §6 e §7 atualizados.
- Commit.

## Checklist de tela (ui-consistency, levantado das telas Lessons, Music e Home)
- **Página:** `section.card.page-card` com `.row.deck-head` e `.home-card-label` (ícone lucide 16 + texto), como Lessons e Music.
- **Painel de XP:** `.music-xp.compact` + `.music-xp-bar` com `role="progressbar"`, como em Music.tsx (2 usos). Não criar outra barra.
- **Títulos dos grupos:** `.prep-group > h2`, como na lista de hoje.
- **Botões:** `.btn`, `.btn.primary`, `.btn.quiet` e `button.icon` com `aria-label`. Nada de `div` clicável: os nós do caminho são `<a>` (abertos) ou `<button>` (trancados).
- **Cores:** só variáveis do tema (`--success`, `--theme-button`, `--surface-raised`, `--line`, `--muted`, `--accent`). O dourado `#e2bd3c` já é literal do Music e só aparece pelas classes reaproveitadas.
- **Estatísticas do fim:** `dl.music-stats`, como no MusicGame.
- **Confete:** `.music-confetti` com 24 `<i>`, como no MusicGame.
- **Avisos:** `.music-toast.cheer` e `.music-combo`.
- **Estados:** "Carregando…" em `.muted` e erro em `.error[role=alert]`, como em Lessons.
- **Movimento:** toda animação nova entra no bloco `prefers-reduced-motion: reduce`.
- **Textos novos (pt-BR, curtos):** "Meta de hoje", "Começar daqui", "Liberar o caminho até aqui?", "dias seguidos", "Som".
