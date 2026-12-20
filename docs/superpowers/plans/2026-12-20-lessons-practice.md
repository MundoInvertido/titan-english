# Lessons — prática interativa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o Praticar da lição por uma sessão misturada de ~10 passos com Questão, Escuta, Fala e Escrita, com resultado por habilidade.

**Architecture:** Uma função pura (`domain/lesson-session.mjs`) monta os passos a partir da lição (exemplos, pontos, exercícios) e soma os resultados; a correção de escrita pela IA ganha prompt/parse em `domain/lesson-ai.mjs` e chamada em `data/llm.ts`; a tela `LessonPractice.tsx` vira o executor da sessão, com um componente por tipo de passo em `screens/lesson-steps.tsx`, reaproveitando `listen`/`transcribe`/`askFeedback` (`data/speech.ts`) e `compareSpeech` (`domain/speech.mjs`).

**Tech Stack:** React 19 + TS + Vite PWA, Firebase Firestore, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-20-lessons-practice-design.md`

## Global Constraints
- Sessão misturada (nunca abas). Rótulo por passo: **Questão**, **Escuta**, **Fala**, **Escrita**.
- Limites: até 4 questões, 2 ditados + 1 "Qual frase você ouviu?", 2 de fala, 1 tradução + 1 frase livre (grammar e mine).
- Acertos: ditado e tradução com nota `compareSpeech` ≥ 80; fala ≥ 70 (melhor tentativa); frase livre só pela IA.
- Abrir lição da trilha nunca chama IA; IA só em "Corrigir com IA", "Dica de pronúncia" e na frase livre.
- Passo que o aparelho não roda (sem voz do navegador para escuta; sem microfone/reconhecimento para fala) é pulado e não conta.
- Praticada = 80% do total da sessão (regra atual, `statusAfter`). Melhor resultado por habilidade em `skills.{questions,listening,speaking,writing} = {right,total}`.
- `git add` só por arquivo. Comandos em `app/`: `npm test`, `npx.cmd tsc --noEmit`, `npx.cmd vite build`. UI em pt-BR, visual atual (checklist de UI em `.superpowers/sdd/2026-12-20-lessons-practice/ui-checklist.md`, copiado do Lessons).

## Review Focus
1. Lição sem exemplos com português (phrasal `pv-mark-1`, lição gerada): a sessão monta sem tradução e sem quebrar (Task 1, teste).
2. Lição com poucas frases (1–2): "Qual frase você ouviu?" completa opções com frases de outros exemplos sem repetir; se não houver 2 frases distintas, o passo some (Task 1, teste).
3. Ditado/tradução com pontuação, maiúscula, apóstrofo curvo ou contração (`I’m` x `I am`): pontuação/maiúscula/apóstrofo não tiram ponto (Task 1, teste com `compareSpeech`).
4. IA devolve JSON quebrado ou sem `correct`: mensagem "A IA não conseguiu corrigir agora." e o passo segue sem contar (Task 2, teste de `parseWriting`).
5. Melhor resultado por habilidade nunca piora numa sessão pior (Task 2, teste de `bestSkills`).

---

### Task 1: Montagem da sessão

**Files:**
- Create: `app/src/domain/lesson-session.mjs`, `app/tests/lesson-session.test.mjs`

**Interfaces:**
- Produces:
  - `buildSession(lesson, seed: string, caps = {voice: true, mic: true}) → Step[]` onde `Step` é um de:
    `{skill:'questions', type:'exercise', exercise}`,
    `{skill:'listening', type:'dictation', sentence}`,
    `{skill:'listening', type:'pick', sentence, options: string[]}`,
    `{skill:'speaking', type:'speak', sentence}`,
    `{skill:'writing', type:'translate', pt, sentence}`,
    `{skill:'writing', type:'free', topic}`.
  - `sentencesOf(lesson) → {en, pt?}[]` (exemplos; nas lições `mine`, frases dos pontos sem pt).
  - `textScore(expected, given) → {score, words}` (= `compareSpeech`).
  - `sessionTotals(results: {skill, ok: boolean|null}[]) → {right, total, bySkill: {[skill]: {right,total}}}` (`ok === null` = pulado, não conta).
- Steps:
- [ ] Testes: lição com 6 exemplos e 8 exercícios → 4 questões, 2 ditados, 1 pick, 2 speak, 1 translate (e +1 free se `kind` grammar); ordem intercalada (nunca 3 passos seguidos da mesma habilidade); mesmo `seed` → mesma sessão, outro `seed` → ordem diferente; `caps.voice=false` → sem dictation/pick; `caps.mic=false` → sem speak; lição sem pt → sem translate; lição `mine` com 3 pontos → free com `topic` = alvo de um ponto; pick com opções distintas contendo a frase, sem pick se < 2 frases; `textScore("I'm fine.", "i’m fine")` = 100; `sessionTotals` ignora `null`.
- [ ] Rodar `node --test tests/lesson-session.test.mjs` → FAIL (módulo não existe).
- [ ] Implementar (embaralhamento com PRNG simples semeado por hash da string; intercalar por rodízio de habilidades).
- [ ] Rodar → PASS. `npm test` → PASS.
- [ ] Commit `Lessons: montagem da sessão de prática`.

### Task 2: Correção de escrita e melhor resultado

**Files:**
- Modify: `app/src/domain/lesson-ai.mjs`, `app/src/data/llm.ts`, `app/src/domain/lessons.mjs`, `app/src/data/lessons.ts`
- Test: `app/tests/lesson-ai.test.mjs`, `app/tests/lessons.test.mjs`

**Interfaces:**
- Produces:
  - `buildWritingPrompt({task: 'translate'|'free', pt?, reference?, topic?, answer}) → string` (pt-BR, pede JSON `{"correct": boolean, "corrected": string, "explanation": string}`, explicação ≤ 60 palavras, aceita variações naturais na tradução).
  - `parseWriting(text) → {correct, corrected, explanation} | null` (null sem `correct` booleano ou sem `corrected`).
  - `correctWritingWithLlm(input, providers): Promise<{correct, corrected, explanation}>` em `llm.ts` (via `ask`).
  - `bestSkills(prev, now) → skills` em `lessons.mjs`: por habilidade, fica o de maior razão right/total (empate: maior total); habilidade ausente em `now` mantém `prev`.
  - `savePractice(id, right, total, prev, skills?)` grava também `skills: bestSkills(prev?.skills, skills)`; `LessonDoc.skills?`.
- Steps:
- [ ] Testes: `parseWriting` com JSON em bloco ```json, com JSON quebrado (null), sem `correct` (null); prompt contém a resposta e, em translate, o pt e a referência; `bestSkills` não piora, soma habilidade nova, mantém a ausente.
- [ ] FAIL → implementar → PASS; `npx.cmd tsc --noEmit` limpo.
- [ ] Commit `Lessons: correção de escrita pela IA e melhor resultado por habilidade`.

### Task 3: Tela da sessão

**Files:**
- Create: `app/src/screens/lesson-steps.tsx`
- Modify: `app/src/screens/LessonPractice.tsx`, `app/src/screens/LessonPage.tsx`, `app/src/styles.css`

**Interfaces:**
- Consumes: Task 1 e 2; `listen`, `listenMode`, `speechSupport`, `transcribe`, `askFeedback`, `toWav` (`data/speech.ts`); `browserSay`; `compareSpeech`.
- Produces: `<LessonPractice lesson providers onDone(right,total,skills) />`; passos `QuestionStep`, `DictationStep`, `PickStep`, `SpeakStep`, `TranslateStep`, `FreeWriteStep`, cada um com `onAnswer(ok: boolean|null)`.
- Steps:
- [ ] Rodar `ui-consistency:finding-patterns` (reaproveita o checklist do Lessons + o desenho de palavras da tela Falar: classes de palavra certa/quase/faltou) antes de escrever a UI.
- [ ] Cabeçalho do passo: "Passo N de M · <Habilidade>" e acertos; barra de progresso como a do Music (`role="progressbar"`).
- [ ] Ditado: toca ao entrar, "Ouvir de novo", "Mais devagar" (rate 0,8), campo, Enter confere, palavras coloridas.
- [ ] Pick: toca a frase, 4 opções com teclas 1–4.
- [ ] Fala: frase visível + Ouvir, Falar/Parar (mesmos erros do Falar), nota e palavras coloridas, Tentar de novo (vale a melhor), Dica de pronúncia (IA, opcional), Pular (conta como erro).
- [ ] Tradução: pt visível, campo, Conferir (sem IA) mostra nota e a frase de referência; "Corrigir com IA" mostra corrigido + explicação e, se a IA disser certo, o passo conta como acerto.
- [ ] Frase livre: campo + "Corrigir com IA" (único jeito de conferir); erro da IA → "A IA não conseguiu corrigir agora." e Próximo sem contar.
- [ ] Resultado: total e por habilidade; "Praticar de novo" (novo seed); grava via `savePractice(..., skills)`. A página mostra o melhor por habilidade no cabeçalho quando existir.
- [ ] `npx.cmd tsc --noEmit`, `npm test` → PASS. No navegador (5173, com login): uma sessão inteira numa lição de gramática e numa de phrasal; tela de celular 375×812; Firefox ou sem reconhecimento → passo de fala por gravação ou pulado.
- [ ] Commit `Lessons: prática com escuta, fala e escrita`.

### Task 4: Publicar e registrar

**Files:**
- Modify: `docs/superpowers/HANDOFF.md`; Create: `docs/superpowers/plans/2026-12-20-lessons-practice-ledger.md`
- [ ] `npm test`, `npx.cmd tsc --noEmit`, `npx.cmd vite build` → PASS.
- [ ] `npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164`; no site: Corrigir com IA responde.
- [ ] Handoff + ledger; commit `Lessons: handoff da prática`; `git push origin main` pela aba do Terminal.
