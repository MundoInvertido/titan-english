# Responder ao vídeo — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No leitor de vídeo, parar nas perguntas (do vídeo ou criadas pela IA), receber a resposta do usuário em inglês (fala ou texto), devolver a correção de um nativo e criar card dela.

**Architecture:** Lógica pura em `src/domain/answer.mjs` (paradas, trecho de contexto, pedidos e leitura da IA, diferença de palavras, montagem do card), testada com `node --test`. Chamadas à IA em `src/data/llm.ts` (padrão `ask`), gravação do card em `src/data/answer.ts`, painel em `src/screens/AnswerVideo.tsx`, ligação no `src/screens/Reader.tsx`.

**Tech Stack:** React 19 + TypeScript + Vite, Firestore, provedores de IA da lista de Ajustes, gravação/transcrição de `data/speech.ts`.

**Spec:** `docs/superpowers/specs/2026-12-21-responder-video-design.md`

## Global Constraints
- Tudo em português do Brasil na tela; perguntas e frases corrigidas em inglês.
- Chave "Parar nas perguntas" desligada por padrão, lembrada em `localStorage` `titan-answer-stop` (`'on'`/ausente).
- Correção: até 4 mudanças; `pron` passa por `cleanPron`, `ipa` por `cleanIpa` (de `domain/gemini-format.mjs`).
- Card: frente = frase natural; verso = português; `notes` = pergunta + tentativa; `video: {id, t}` da pergunta; `source` = `Responder: <título>`; `audioPending: true`; id determinístico `cardId('ans-' + textId, natural)` (de `domain/prepare.mjs`).
- Sem histórico das respostas. Só no leitor de textos com `video` (Vídeos e aba Estudar do Music).
- Nunca registrar chave de API em console/erro. Usar `git add` só nos arquivos da tarefa.
- Comandos em `app/`: `npm test`, `npx.cmd tsc --noEmit`, `npx.cmd vite build`.

## Review Focus
1. Pergunta no fim do vídeo (sem frase seguinte): a parada usa `end = start + 4` e ainda acontece.
2. Pular para trás e assistir de novo: a mesma pergunta não para outra vez na sessão; pular para frente por cima de uma pergunta (seek) não para nela.
3. "Responder aqui" antes da primeira frase ou com o vídeo parado no início: usa a primeira frase, não quebra.
4. Resposta vazia ou só espaços: "Corrigir" fica desativado; transcrição vazia avisa "Não entendi, tente de novo".
5. IA devolve `natural` vazio ou JSON quebrado: `parseCorrection` devolve null (o `ask` passa ao próximo provedor); `ok: true` com `changes` vazio mostra "Está natural".

---

### Task 1: Paradas nas perguntas e trecho de contexto

**Files:**
- Create: `app/src/domain/answer.mjs`
- Test: `app/tests/answer.test.mjs`

**Interfaces:**
- Consumes: `splitSentences(paragraph)` de `domain/sentences.mjs` (`{start, end, text}[]`, alinhado com `times[part][para].t`).
- Produces:
  - `questionStops(parts: string[][], times: ({t:number[]}[]|null)[]) → {part, para, index, text, start, end}[]` — frases terminadas em "?" (ignora aspas/parênteses finais) com tempo; `end` = início da frase seguinte (mesmo parágrafo, parágrafo seguinte, parte seguinte) ou `start + 4`.
  - `dueStop(stops, prevSec: number, nowSec: number, done: Set<string>) → stop | null` — a primeira parada com `prevSec < end <= nowSec` e chave `${part}:${para}:${index}` fora de `done`; devolve null se `nowSec - prevSec > 1.5` (foi um pulo, não reprodução).
  - `stopKey(stop) → string`.
  - `contextBefore(parts, part, para, index, n = 6) → string` — a frase e até `n` frases anteriores (atravessando parágrafos da mesma parte), unidas por espaço.

- [ ] **Step 1: Write the failing tests** em `tests/answer.test.mjs`:
  - `questionStops acha perguntas e o fim pela frase seguinte`: parts `[['Hello there. Where did she go? She left.', 'Why?']]`, times `[[{t:[0,2,5]},{t:[9]}]]` → 2 paradas; a 1ª `{para:0,index:1,text:'Where did she go?',start:2,end:5}`; a 2ª `{para:1,index:0,start:9,end:13}`.
  - `questionStops aceita aspas depois do ponto de interrogação`: `'He asked, "Ready?"'` com `t:[0]` → 1 parada.
  - `questionStops ignora parte sem tempos`: times `[null]` → `[]`.
  - `dueStop dispara ao cruzar o fim`: com a 1ª parada acima, `dueStop(s, 4.8, 5.1, new Set())` → a parada; `dueStop(s, 5.1, 5.3, …)` → null; com `done` contendo `stopKey` → null.
  - `dueStop ignora pulo`: `dueStop(s, 1, 6, new Set())` → null.
  - `contextBefore junta a frase e as anteriores`: `contextBefore([['A one. B two.', 'C three?']], 0, 1, 0, 6)` → `'A one. B two. C three?'`; com `n = 1` → `'B two. C three?'`.
- [ ] **Step 2:** `npm test` → falha (módulo não existe).
- [ ] **Step 3:** implementar as quatro funções em `src/domain/answer.mjs` (comentário de cabeçalho em português, como os outros módulos).
- [ ] **Step 4:** `npm test` → tudo passa.
- [ ] **Step 5:** commit `Responder ao vídeo: paradas nas perguntas (domínio)` com `git add -- src/domain/answer.mjs tests/answer.test.mjs`.

### Task 2: Pedidos à IA, diferença de palavras e card

**Files:**
- Modify: `app/src/domain/answer.mjs`
- Test: `app/tests/answer.test.mjs`

**Interfaces:**
- Consumes: `cleanPron`, `cleanIpa` (`domain/gemini-format.mjs`); `cardId` (`domain/prepare.mjs`).
- Produces:
  - `buildQuestionPrompt(context: string, title: string) → string`; `parseQuestion(text) → {en: string, pt: string} | null` (JSON `{"en","pt"}`, `en` termina em "?", até 200 caracteres).
  - `buildCorrectionPrompt({question, answer, intent?: string, title}) → string`; `parseCorrection(text) → Correction | null`, com `Correction = {ok: boolean, natural: string, changes: {from: string, to: string, why: string}[], pt: string, ipa: string, pron: string}`; null se `natural` vazio; `changes` cortado em 4.
  - `changedWords(mine: string, natural: string) → {word: string, changed: boolean}[]` — palavras de `natural`, marcadas `changed` quando não fazem parte da maior subsequência comum com `mine` (comparação sem maiúsculas e sem pontuação).
  - `buildAnswerCard({textId, title, deckId, question, answer, correction, video: {id, t}, now}) → Card` (formato de `data/cards.ts`, `expression: null`).
- O pedido de correção diz: o usuário brasileiro responde à pergunta de um vídeo; se já soar natural, `ok: true` e `natural` igual à resposta; senão a versão que um nativo americano diria, mantendo a ideia (e usando `intent` em português se vier); `why` em português, uma linha; `pron` só com letras do português; responder SOMENTE JSON. Leitura de JSON tolerante a cercas ``` como `readJson` de `lesson-ai.mjs` (copiar a função local, não exportar de lá).

- [ ] **Step 1: Write the failing tests:**
  - `parseQuestion lê en e pt`: `'```json\n{"en":"What would you do?","pt":"O que você faria?"}\n```'` → `{en:'What would you do?', pt:'O que você faria?'}`; `'{"en":"No mark","pt":"x"}'` → null; `'lixo'` → null.
  - `parseCorrection limpa e limita`: 6 changes → 4; `pron: 'xi uént'` mantido e `pron: 'ʃi'` vira `''`; `natural: ''` → null; `ok` ausente → `false`.
  - `buildCorrectionPrompt inclui pergunta, resposta e intenção`: contém `'Where did she go?'`, `'she go to second'`, `'segundo andar'`; sem `intent` não contém `'português do usuário'` (rótulo da linha opcional).
  - `changedWords marca o que é novo`: `changedWords('she go to second', 'She went to the second floor.')` → changed nas palavras `went`, `the`, `floor.` e não em `She`, `to`, `second`.
  - `buildAnswerCard monta o card`: id = `cardId('ans-T1', natural)`; `front` = natural; `back` = pt; `notes` contém a pergunta e a resposta; `source` = `'Responder: Vídeo X'`; `video` = `{id:'abc', t:2}`; `audioPending: true`; `expression: null`.
- [ ] **Step 2:** `npm test` → falha.
- [ ] **Step 3:** implementar em `src/domain/answer.mjs`.
- [ ] **Step 4:** `npm test` → passa.
- [ ] **Step 5:** commit `Responder ao vídeo: pedidos à IA e card (domínio)`.

### Task 3: Painel de resposta

**Files:**
- Modify: `app/src/data/llm.ts` (`questionWithLlm`, `correctAnswerWithLlm` pelo `ask`)
- Create: `app/src/data/answer.ts` (`createAnswerCard`)
- Create: `app/src/screens/AnswerVideo.tsx`
- Modify: CSS do leitor (o mesmo arquivo onde está o painel do Ouvir em vídeos), classes `answer-panel*`

**Interfaces:**
- Consumes: Task 2; `listen`, `listenMode`, `remoteScoring`, `transcribe`, `speechSupport` (`data/speech.ts`); voz do navegador como o resto do app (`data/browser-voice.ts`).
- Produces:
  - `questionWithLlm(context: string, title: string, providers) → Promise<{en, pt}>`; `correctAnswerWithLlm(input, providers) → Promise<Correction>`.
  - `createAnswerCard(input: Parameters<typeof buildAnswerCard>[0]) → Promise<string>` (grava com `setDoc` + `acked`, devolve o id).
  - `<AnswerVideo text={TextDoc} question={{en: string, pt?: string, t: number} | {pending: true}} providers onReplay={() => void} onContinue={() => void} />`.
- Comportamento: título "Sua vez"; pergunta em inglês (pt embaixo, se houver) com **Ouvir no vídeo** (`onReplay`); campo "Sua resposta em inglês" + **Falar** (gravando: barra de nível e **Parar**; com `remoteScoring` grava e chama `transcribe`, senão usa `alternatives[0]`; o texto vai para o campo, editável); "O que você queria dizer (português, opcional)"; **Corrigir** (desativado com resposta vazia). Resultado: "Você disse" (a resposta), "Um nativo diria" (`changedWords`, mudadas em `<mark>`), lista das mudanças `de → para — motivo`, ou "Está natural" com `ok`; botões **Ouvir** (voz do navegador da frase natural), **Tentar de novo** (limpa resultado, mantém pergunta), **Criar card** (vira "Card criado ✓"), **Continuar o vídeo** (`onContinue`). Erros da IA na linha `.error` com a mensagem do provedor. Esc fecha (= continuar).

- [ ] **Step 1:** implementar `questionWithLlm`, `correctAnswerWithLlm`, `createAnswerCard`.
- [ ] **Step 2:** implementar `AnswerVideo.tsx` e o CSS (painel no rodapé no estilo do painel do Ouvir em vídeos; abaixo de 700px ocupa a largura toda).
- [ ] **Step 3:** `npx.cmd tsc --noEmit` e `npm test` → sem erros.
- [ ] **Step 4:** conferir numa prévia sem login (`app/preview.html` + `src/preview.tsx` temporários, com IA falsa) a pergunta, digitar, resultado com marcas, "Está natural" e erro; apagar a prévia.
- [ ] **Step 5:** commit `Responder ao vídeo: painel de resposta`.

### Task 4: Ligar no leitor

**Files:**
- Modify: `app/src/screens/Reader.tsx`

**Interfaces:**
- Consumes: `questionStops`, `dueStop`, `stopKey`, `contextBefore` (Task 1); `AnswerVideo`, `questionWithLlm` (Task 3).
- Comportamento:
  - Em `.video-tools`, chave **Parar nas perguntas** (`aria-pressed`, `titan-answer-stop`) e botão **Responder aqui**.
  - `stops = useMemo(questionStops(parts, times))`; no `onTime`, com a chave ligada e sem painel aberto, `dueStop(stops, prev, sec, done)` → pausa (`setPauseVideo`), marca em `done` (ref, por sessão do leitor) e abre o painel com `{en: stop.text, t: stop.start}`.
  - **Responder aqui:** frase atual por `sentenceAtTime(times, videoNow + 0.3)` (sem resultado: a 1ª frase), pausa o vídeo, abre o painel em `{pending: true}` e chama `questionWithLlm(contextBefore(...), text.title, providers)`; erro fecha o pendente e mostra a mensagem no painel.
  - `onReplay`: `setSeek` do trecho da pergunta (de `t` até o fim da frase, sem loop). `onContinue`: fecha o painel e retoma com `setSeek({start: videoNow, end: null, loop: false})`.
  - Com o Repetir frase ligado, a parada nas perguntas não dispara.
- [ ] **Step 1:** implementar no `Reader.tsx`.
- [ ] **Step 2:** `npx.cmd tsc --noEmit`, `npm test`, `npx.cmd vite build` → sem erros.
- [ ] **Step 3:** conferir com login na 5173 (`preview_start` `titan-english-app`) num vídeo salvo com "?": a parada, Continuar, não parar de novo ao voltar, Responder aqui, Criar card (o card aparece na Biblioteca com `Responder:`). Sem IA no localhost (App Check), conferir a correção no site publicado.
- [ ] **Step 4:** commit `Responder ao vídeo: no leitor`.

### Task 5: Publicar e registrar

**Files:**
- Modify: `docs/superpowers/HANDOFF.md`
- Create: `docs/superpowers/plans/2026-12-21-responder-video-ledger.md` (linhas `Ruling:`)

- [ ] **Step 1:** publicar no Firebase (`npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164`) e conferir no site real a correção pela IA e o card.
- [ ] **Step 2:** atualizar o HANDOFF (item em "O que já existe", "Não verificado", próximos passos) e o ledger.
- [ ] **Step 3:** commit e `git push origin main` pelo `run_in_terminal`.
