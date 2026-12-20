# Music: ajustar versos — plano

> Execução inline (superpowers:executing-plans), na pasta principal em `main`, como as rodadas anteriores do Music.

**Spec:** `docs/superpowers/specs/2026-12-20-music-verse-sync-design.md`

## Global Constraints
- `git add` só por arquivo; outra conversa trabalha nesta pasta.
- Visual do Titan Study / Music; textos em português do Brasil.
- Testes: `npm test` em `app/` (node --test).

## Review Focus
- Letra sem tempos (colada sem LRC): a aba avisa e não quebra.
- Salvar duas vezes: `origTimes` guarda só a primeira versão.
- Ajuste geral diferente de zero ao abrir: aparece embutido nos tempos e é zerado ao salvar.
- Marcar tocando parado no meio: versos seguintes continuam em ordem.
- Espaço no modo Marcar não rola a página nem aciona outro botão.

### Task 1: funções de tempo (`app/src/domain/verse-sync.mjs`, teste `app/tests/verse-sync.test.mjs`)
- `nudgeVerse(starts, i, delta, gap = 0.1)` → cópia com o verso i movido, preso entre vizinhos ± gap; arredonda a 0,01.
- `shiftAll(starts, delta)` → todos movidos, sem ir abaixo de 0.
- `markVerse(starts, i, t, gap = 0.1)` → verso i em t (nunca antes do anterior + gap); os seguintes andam o mesmo tanto.
- `timesFromStarts(paragraphs, starts)` → `lyricsToPart` com esses começos (`times`).
- Testes: limites dos vizinhos, primeiro/último verso, marcar leva os seguintes, `shiftAll` não fica negativo, `timesFromStarts` recalcula frases internas.

### Task 2: gravação (`app/src/data/music.ts`)
- `saveVerseTimes(textId, paragraphs, starts)`: lê a parte 0; se não houver `origTimes`, guarda os `times` atuais nela; grava `times`; texto: `music.offset` 0, `music.synced` true.
- `restoreVerseTimes(textId)`: `times = origTimes`, offset 0.
- `loadVerseTimes(textId)` devolve `{paragraphs, starts (crus), hasOriginal}`.

### Task 3: tela `app/src/screens/MusicSync.tsx` + aba
- Aba em `MusicPage.tsx` (`tab: 'play' | 'study' | 'sync'`), rota `/ajustar` em `main.tsx`.
- `AddMusic.tsx`: depois de criar, `#/musicas/<id>/ajustar` quando a letra tem tempos e não veio da legenda.
- CSS em `styles.css`, poucas regras `music-verses`.

### Task 4: verificar no navegador com login, publicar, handoff/ledger.
