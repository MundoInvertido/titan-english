# Music: karaokê com nota — plano

> Execução inline em `main`, na pasta principal, commit por arquivo (como as rodadas do Music).

**Spec:** `docs/superpowers/specs/2026-12-22-music-karaoke-design.md`

## Global Constraints
- `git add` só por arquivo; outra conversa trabalha nesta pasta.
- Visual do Music; textos em português do Brasil; testes `npm test` em `app/`.

## Review Focus
- Trecho reconhecido que atravessa dois versos: conta para os dois (a comparação ignora palavras sobrando).
- Verso sem nada ouvido: nota 0, palavras todas faltando.
- Sair no meio: só os versos já passados contam.
- O navegador para o reconhecimento sozinho (silêncio, rede): religa enquanto a música toca.
- Verso só com "♪"/pontuação: não entra na média.

### Task 1: `app/src/domain/karaoke.mjs` + `app/tests/karaoke.test.mjs`
- `KARAOKE_LAG = 1.5`; `verseWindows(starts, lastLen = 6)` → `{from, to}[]` (`to` = próximo começo + lag; último = começo + lastLen + lag).
- `heardIn(segments, w)` → texto dos trechos `{from, to, text}` que se cruzam com a janela, na ordem.
- `scoreVerse(verse, heard)` → `compareSpeech` + `missed: {start, end, word}[]` (posições no verso, sem pontuação nas pontas), ou `null` se o verso não tem palavras.
- `karaokeAverage(scores)` → média arredondada dos não nulos (0 sem nenhum).

### Task 2: `listenContinuous` em `app/src/data/speech.ts`
- `listenContinuous({onResult(key, text, final), onState(on), onError(msg)})` → `{stop}`; contínuo, interino, religa no `onend` até `stop`.

### Task 3: `app/src/screens/MusicKaraoke.tsx`, opção Cantar em `MusicGame.tsx`, CSS.

### Task 4: testar com login (microfone simulado), publicar, handoff/ledger.
