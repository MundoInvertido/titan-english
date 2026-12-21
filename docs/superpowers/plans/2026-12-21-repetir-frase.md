# Repetir qualquer frase do vídeo — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Parar em cada frase do vídeo (ou numa escolhida) para o usuário repetir em voz alta e receber nota por palavra.

**Architecture:** `domain/answer.mjs` ganha `sentenceStops` (filtro) e `stopMode`; `VideoPlayer` aceita `rate` no `Seek`; painel novo `screens/RepeatVideo.tsx`; `Reader.tsx` troca a chave por seletor e abre o painel certo.

**Tech Stack:** React 19 + TS, `domain/speech.mjs` (`bestAlternative`, `compareSpeech`, `scoreBand`), `data/speech.ts`.

**Spec:** `docs/superpowers/specs/2026-12-21-repetir-frase-design.md`

## Global Constraints
- Seletor em `localStorage` `titan-answer-stop`: `questions` | `every` | ausente; `on` (antigo) = `questions`.
- Mínimo de 4 palavras para parar no modo "Em cada frase". Devagar = 0,75×.
- Textos da tela em português; `git add` só dos arquivos da tarefa; commits em `main` (prática do projeto).

## Review Focus
1. Modo "Em cada frase" numa pergunta: abre Repita (não "Sua vez").
2. Continuar depois do Devagar: o vídeo volta a 1×.
3. Enter/R com o foco num botão do painel não disparam duas ações.
4. Frase com 3 palavras não para; com 4 para.
5. Grifar a frase já grifada mostra "Esse trecho já está grifado." no painel.

---

### Task 1: Paradas por modo (domínio)
**Files:** Modify `app/src/domain/answer.mjs`; Test `app/tests/answer.test.mjs`
**Produces:** `sentenceStops(parts, times, keep: (text: string) => boolean)` (mesmo formato de `questionStops`, que passa a usá-la); `MIN_REPEAT_WORDS = 4`; `stopsFor(parts, times, mode: 'questions'|'every')`; `readStopMode(raw: string|null) → 'off'|'questions'|'every'`.
- [ ] Testes: `stopsFor every ignora frases com menos de 4 palavras` (parts `[['Yes. I want to go home. Where did she go?']]`, t `[0,1,3]` → 2 paradas, índices 1 e 2); `stopsFor questions só perguntas` (→ 1); `readStopMode` (`'on'`→`questions`, `'every'`→`every`, `null`/`'x'`→`off`). Ver falhar, implementar, ver passar, commit.

### Task 2: Velocidade no player e painel Repita
**Files:** Modify `app/src/screens/VideoPlayer.tsx` (`Seek.rate?: number`; no seek, `setPlaybackRate(seek.rate ?? 1)`), `app/src/screens/HearVideos.tsx` (exportar `ScoreRing`); Create `app/src/screens/RepeatVideo.tsx`; Modify `app/src/styles.css` (`repeat-*`, reaproveita `answer-panel`).
**Produces:** `<RepeatVideo sentence: string providers onReplay(rate: number) onContinue onHighlight: () => Promise<void> />`.
- Falar: `remoteScoring(providers)` → `listen(..., 'record')` + `transcribe` + `compareSpeech(sentence, text)`; senão `listen(..., 'recognize')` + `bestAlternative(sentence, alternatives)`. Resultado: `ScoreRing` + palavras com classes `speech-word speech-<status>`.
- Teclas (fora de campos de texto): Enter = Continuar, R = Ouvir de novo, Esc = Continuar; `preventDefault` para o botão focado não repetir a ação.
- [ ] Implementar; `tsc` limpo; prévia sem login conferindo nota com reconhecimento falso (prop `score` trocável) e as teclas; apagar a prévia; commit.

### Task 3: Seletor e ligação no leitor
**Files:** Modify `app/src/screens/Reader.tsx`
- Seletor `<select>` "Parar:" (Desligado / Nas perguntas / Em cada frase) no lugar da chave; `stops = stopsFor(parts, times, mode)`.
- Parada: em `every` abre `{kind: 'repeat', sentence, part, para, index, t, end}`; em `questions`, o "Sua vez" de hoje.
- Botão **Repetir esta** (frase atual por `sentenceAtTime`, ou a primeira).
- `onReplay(rate)`: `setSeek({start: t, end: null, loop: false, rate})` + `replayEnd`. Continuar: seek em `videoNow` com `rate: 1`.
- Grifar a frase: `addHighlightTo(text.id, part, para, s.start, s.end, paragraph, highlights, providers)` com o trecho de `splitSentences`.
- [ ] Implementar; `tsc`, `npm test`, `vite build`; conferir com login (modo Em cada frase para, Ouvir de novo, Devagar, Continuar volta a 1×, Repetir esta, Grifar a frase); commit.

### Task 4: Publicar e registrar
- [ ] Firebase, HANDOFF, ledger em `plans/2026-12-21-repetir-frase-ledger.md`, commit e `git push origin main` pelo terminal.
