# Repetir e responder nos textos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No estudo por texto, a voz do leitor para para o usuário repetir cada frase ou responder a uma pergunta da IA por parágrafo.

**Architecture:** As decisões de parada ficam puras em `domain/practice.mjs`. O `ReaderPlayer` avisa o fim de cada frase e sabe tocar só um trecho. O hook `useTextPractice` junta os dois e abre os painéis atuais (`RepeatVideo`, `AnswerVideo`), que ganham textos próprios para quando a fonte é um texto.

**Tech Stack:** React 19 + TypeScript, `node --test`, Web Speech / OpenAI pelo `ReaderPlayer`.

**Spec:** `docs/superpowers/specs/2026-12-23-praticar-texto-design.md`

## Global Constraints
- Só em textos sem `text.video`. Nos vídeos, nada muda (telas, teclas, pedidos à IA, cards).
- `localStorage` `titan-practice-stop`: `every` | `paragraphs`; ausente = desligado. Não tocar em `titan-answer-stop`.
- Opções, nesta ordem: "Desligado", "Em cada frase", "Perguntas por parágrafo".
- Frase para com 4+ palavras (`MIN_REPEAT_WORDS`). Bloco de pergunta: 12+ palavras. Devagar = 0,75×.
- IA só é chamada numa parada do modo ligado ou no toque em Responder aqui. Nunca adiantar perguntas.
- Textos da tela em português. `git add` só dos arquivos da tarefa (há `app/tsconfig.tsbuildinfo` solto: não commitar).
- Comandos rodam em `app/`.

## Padrões de tela (referência: a barra e os painéis do vídeo)
- Barra: `div.row.video-tools` com `label.video-stop` + `select.lib-select` e botões `btn quiet` com ícones de 16 px (`Mic`, `MessageCircleQuestion`), `aria-hidden` nos ícones.
- Barra fixa ao rolar, como `.video-dock` (`sticky; top: 0; z-index: 5; background: var(--card)`): sem isso, marcar uma frase no meio do texto obrigaria a voltar ao topo.
- Painéis: os mesmos `answer-panel`; erro em `p.error[role=alert]`, espera em `p.muted[role=status]`.
- Cores só por `var(--…)`; frase marcada pela API de destaque do CSS, como `::highlight(speaking)`.

## Review Focus
1. Fechar o painel enquanto a IA ainda cria a pergunta: a resposta atrasada não reabre nada (Tarefa 4, roteiro 6).
2. Falar enquanto a voz toca: o microfone não pode gravar a voz do leitor (Tarefa 3, passo 1; roteiro 3).
3. Última frase ou parágrafo do texto: Continuar encerra a leitura, sem erro (Tarefa 4, roteiro 7).
4. Tocar numa frase, trocar de parte ou parar a voz com o painel aberto: o painel fecha (Tarefa 4, roteiro 8).
5. Parágrafos vazios ou curtos no fim da parte não geram pergunta sobre nada (Tarefa 1, testes).

---

### Task 1: Paradas e blocos de parágrafo (domínio)

**Files:**
- Create: `app/src/domain/practice.mjs`
- Modify: `app/src/domain/answer.mjs` (exportar `wordCount`)
- Test: `app/tests/practice.test.mjs`

**Interfaces:**
- Consumes: `MIN_REPEAT_WORDS`, `wordCount(s: string): number` de `answer.mjs`.
- Produces (`Pos = {part, para, sent}`, `Sents = {text: string}[][][]`, por parte, parágrafo e frase):
  - `MIN_BLOCK_WORDS = 12`
  - `readPracticeMode(raw: string|null): 'off'|'every'|'paragraphs'`
  - `blocksOf(paras: {text: string}[][]): {from: number, to: number}[]` (índices de parágrafos)
  - `blockAt(sents, pos): {from: Pos, to: Pos}`
  - `practiceStop(sents, pos, mode): null | {kind: 'repeat'} | {kind: 'ask', from: Pos, to: Pos}`
  - `blockText(sents, from, to, max = 12): string` (últimas `max` frases do bloco, para o pedido à IA)

- [ ] **Step 1: Escrever os testes**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readPracticeMode, blocksOf, blockAt, practiceStop, blockText} from '../src/domain/practice.mjs';
import {splitSentences} from '../src/domain/sentences.mjs';

const S = parts => parts.map(p => p.map(splitSentences));
const LONG = 'The old man walked down to the river. He sat there until the sun went away.'; // 8 + 8 palavras
const at = (part, para, sent) => ({part, para, sent});

test('readPracticeMode', () => {
  assert.deepEqual(['every', 'paragraphs', 'on', null].map(readPracticeMode), ['every', 'paragraphs', 'off', 'off']);
});

test('blocksOf junta parágrafo curto ao seguinte', () => {
  assert.deepEqual(blocksOf(S([['Chapter one.', LONG, LONG]])[0]), [{from: 0, to: 1}, {from: 2, to: 2}]);
});

test('blocksOf no fim da parte: 4+ palavras pergunta, menos não', () => {
  assert.deepEqual(blocksOf(S([[LONG, 'He was very happy.']])[0]), [{from: 0, to: 0}, {from: 1, to: 1}]);
  assert.deepEqual(blocksOf(S([[LONG, 'The end.']])[0]), [{from: 0, to: 0}]);
});

test('blocksOf ignora parágrafos vazios nas pontas do bloco', () => {
  assert.deepEqual(blocksOf(S([['', 'He was very happy.', '']])[0]), [{from: 1, to: 1}]);
  assert.deepEqual(blocksOf([]), []);
});

test('practiceStop em cada frase: só com 4+ palavras', () => {
  const s = S([['Yes, I do. I want to go home.']]);
  assert.equal(practiceStop(s, at(0, 0, 0), 'every'), null);
  assert.deepEqual(practiceStop(s, at(0, 0, 1), 'every'), {kind: 'repeat'});
  assert.equal(practiceStop(s, at(0, 0, 1), 'off'), null);
});

test('practiceStop por parágrafo: só na última frase do bloco', () => {
  const s = S([['Chapter one.', LONG]]);
  assert.equal(practiceStop(s, at(0, 0, 0), 'paragraphs'), null);
  assert.equal(practiceStop(s, at(0, 1, 0), 'paragraphs'), null);
  assert.deepEqual(practiceStop(s, at(0, 1, 1), 'paragraphs'), {kind: 'ask', from: at(0, 0, 0), to: at(0, 1, 1)});
});

test('blockAt acha o bloco; fora de bloco, o próprio parágrafo', () => {
  const s = S([['Chapter one.', LONG, 'The end.']]);
  assert.deepEqual(blockAt(s, at(0, 0, 0)), {from: at(0, 0, 0), to: at(0, 1, 1)});
  assert.deepEqual(blockAt(s, at(0, 2, 0)), {from: at(0, 2, 0), to: at(0, 2, 0)});
});

test('blockText junta as frases e limita às últimas', () => {
  const s = S([['Chapter one.', LONG]]);
  assert.equal(blockText(s, at(0, 0, 0), at(0, 1, 1)), `Chapter one. ${LONG}`);
  assert.equal(blockText(s, at(0, 0, 0), at(0, 1, 1), 1), 'He sat there until the sun went away.');
});
```

- [ ] **Step 2: Ver falhar.** `node --test tests/practice.test.mjs` → módulo não encontrado.
- [ ] **Step 3: Implementar.** `blocksOf` percorre os parágrafos somando palavras e fecha o bloco ao chegar em 12; a sobra vira bloco se tiver 4+ palavras. `from` e `to` são sempre parágrafos com frases.
- [ ] **Step 4: Ver passar.** `node --test tests/practice.test.mjs tests/answer.test.mjs` → 0 falhas.
- [ ] **Step 5: Commit** `Praticar no texto: paradas por frase e por parágrafo (domínio)`

### Task 2: Pedidos à IA e card sem vídeo

**Files:**
- Modify: `app/src/domain/answer.mjs`, `app/src/data/llm.ts`, `app/src/data/answer.ts`
- Test: `app/tests/answer.test.mjs`

**Interfaces:**
- Produces:
  - `buildQuestionPrompt(context, title, kind = 'video')`, `buildCorrectionPrompt({question, answer, intent, title, kind = 'video'})`, `kind: 'video'|'text'`
  - `questionWithLlm(context, title, providers, kind?)`; `correctAnswerWithLlm` aceita `kind?` no `input`
  - `AnswerCardInput.video?: {id: string; t: number}`; `buildAnswerCard` sem `video` não cria o campo e usa `source: 'Texto: <título>'`

- [ ] **Step 1: Escrever os testes**

```js
import {originOf} from '../src/domain/library.mjs';

test('pedidos para texto não falam de vídeo; o padrão continua igual', () => {
  const q = buildQuestionPrompt('He left.', 'Livro', 'text');
  assert.doesNotMatch(q, /vídeo|ouvir|espectador/);
  assert.match(q, /He left\./);
  assert.match(buildQuestionPrompt('He left.', 'Filme'), /vídeo/);
  const c = {question: 'Why?', answer: 'because', title: 'Livro'};
  assert.doesNotMatch(buildCorrectionPrompt({...c, kind: 'text'}), /vídeo/);
  assert.match(buildCorrectionPrompt(c), /vídeo/);
});

test('buildAnswerCard sem vídeo: origem Texto e sem o campo video', () => {
  const correction = {ok: true, natural: 'He left early.', changes: [], pt: 'Ele saiu cedo.', ipa: '', pron: ''};
  const c = buildAnswerCard({textId: 'T1', title: 'Livro', deckId: 'D1', question: 'Why?', answer: 'x', correction, now: 10});
  assert.equal('video' in c, false); // o Firestore recusa undefined
  assert.equal(c.source, 'Texto: Livro');
  assert.equal(originOf(c), 'text');
  assert.equal(c.deckId, 'D1');
});
```

- [ ] **Step 2: Ver falhar.** `node --test tests/answer.test.mjs`
- [ ] **Step 3: Implementar.** No pedido de texto: "um texto que ele está lendo", "o trecho que ele acabou de ler", "dirigida ao leitor"; o resto do pedido é igual.
- [ ] **Step 4: Ver passar.** `node --test tests/answer.test.mjs` e `npx tsc --noEmit`, na mesma chamada → sem erros.
- [ ] **Step 5: Commit** `Praticar no texto: pedidos à IA e card sem vídeo`

### Task 3: Painéis e voz prontos para texto

**Files:**
- Modify: `app/src/screens/RepeatVideo.tsx`, `app/src/screens/AnswerVideo.tsx`, `app/src/data/reader-audio.ts`

**Interfaces:**
- Produces:
  - `RepeatVideo`: props opcionais `source?: 'video'|'text'` (padrão `'video'`) e `onListen?: () => void`
  - `AnswerVideo`: as mesmas duas, mais `onClose?: () => void` (padrão: `onContinue`)
  - `ReaderPlayer` Options: `onSentenceEnd?: (pos: Pos) => boolean` (true = segurar aqui)
  - `ReaderPlayer.playRange(from: Pos, to: Pos, rate?: number): void` e `ReaderPlayer.hold(): void`

- [ ] **Step 1: Painéis.** `onListen` é chamado ao tocar em Falar, antes de `listen()`. Com `source === 'text'`:
  - enquanto o microfone ouve, Ouvir de novo, Devagar, Ouvir o trecho e a tecla R não fazem nada (botões `disabled`);
  - rótulos: X = "Fechar e continuar a leitura"; "Ouvir no vídeo" = "Ouvir o trecho"; "Continuar o vídeo" = "Continuar"; espera = "Criando uma pergunta sobre o parágrafo…";
  - no `AnswerVideo`, X e Esc chamam `onClose`; com `questionError`, aparece o botão `btn primary` "Continuar" (`onContinue`);
  - `makeCard` não exige mais `text.video`: manda `video` só quando existe. `correct` recebe `kind: source`.
- [ ] **Step 2: Player.**
  - No fim natural de cada frase (não em pausa, parada ou troca): num `playRange`, segura ao terminar `to` e não chama `onSentenceEnd`; fora dele, segura se `onSentenceEnd(pos)` devolver true; senão, segue para a próxima.
  - Segurar = estado `paused`, posição e destaque mantidos, sem áudio pendente. `hold()` faz o mesmo na hora e não faz nada se `stopped`.
  - `rate` de `playRange` vale só para o trecho, nas duas vozes; `play`, `stop` e outro `playRange` o apagam.
  - Erro da voz do navegador numa frase conta como fim dela, como hoje.
- [ ] **Step 3: Conferir.** `npx tsc --noEmit` e `npm test`, na mesma chamada → sem erros, 0 falhas.
- [ ] **Step 4: Commit** `Praticar no texto: painéis e voz do leitor param por frase`

### Task 4: Barra e ligação no leitor

**Files:**
- Create: `app/src/screens/TextPractice.tsx`
- Modify: `app/src/screens/Reader.tsx`, `app/src/styles.css`

**Interfaces:**
- Consumes: tudo das Tarefas 1 a 3; `nextPos` de `sentences.mjs`; `addHighlightTo`.
- Produces: `useTextPractice(o)` → `{bar: ReactNode, panel: ReactNode, marked: Pos|null, toggleMark(pos: Pos): void, onSentenceEnd(pos: Pos): boolean, rearm(): void, close(): void}`. `o`: `text, sents, parts, providers, highlights, player (ref), speaking, playing, firstVisible: () => Pos|null`, e `ask = questionWithLlm` trocável na prévia.

**Regras do hook:**
- Dois modos: o **escolhido** (seletor, salvo) e o **em vigor** (ref). `rearm()` e mudar o seletor igualam o segundo ao primeiro.
- Painel aberto guarda `resume: Pos|null`: aberto por parada → `nextPos` da frase; aberto por botão com a voz tocando → a frase falada; aberto em silêncio → `null`.
- **Repetir esta / Responder aqui:** frase = falada ?? marcada ?? primeira visível. Seguram a voz (`hold`). Responder aqui usa `blockAt`.
- **Continuar no Repita:** em vigor = `every`; toca a partir de `nextPos` da frase do painel, mesmo se aberto em silêncio. Sem próxima, `stop()`.
- **Continuar no Sua vez:** em vigor = escolhido; toca `resume`, ou `stop()` se for null.
- **Fechar (X, Esc):** em vigor = `off`; toca `resume`, ou `stop()` se for null.
- **Ouvir de novo / Devagar:** `playRange(frase, frase, 1 | 0.75)`. **Ouvir o trecho:** `playRange(from, to)`.
- Cada pergunta tem um número; resposta ou erro da IA com número antigo é descartado. `close()` invalida o número.
- `close()` só tira o painel da tela, sem mexer na voz; é diferente da ação Fechar (X, Esc), que também retoma a leitura.

- [ ] **Step 1: Hook e barra.** `bar` é um `div.text-practice` com o conteúdo descrito em "Padrões de tela"; botões `disabled` sem partes carregadas ou com painel aberto; dica: "Toque numa frase para escolher qual praticar."
- [ ] **Step 2: Leitor.** Só quando `!text.video`:
  - `bar` antes de "Gerar lição"; clique nela não chega ao `jump`; `panel` junto dos outros painéis;
  - `onSentenceEnd` lido por ref (o player é criado uma vez);
  - `jump` com a voz parada chama `toggleMark`; com a voz ativa, `close()` e depois toca dali;
  - `listen()` chama `rearm()`; Ouvir/parar, frase anterior/próxima, Continuar do player e trocar de parte chamam `close()` antes; trocar de parte também desmarca.
- [ ] **Step 3: CSS.** `.text-practice` fixa como `.video-dock`; `::highlight(practice)` só com sublinhado `var(--accent)`, sem fundo, para não parecer grifo nem frase falada. O destaque da marca não rola a página.
- [ ] **Step 4: Verificar.** `npx tsc --noEmit`, `npm test` e `npx vite build`, na mesma chamada → sem erros, 0 falhas.
- [ ] **Step 5: Prévia sem login.** `app/preview.html` + `app/src/preview.tsx` temporários, com texto de 2 partes, `ask`/`correct`/`saveCard` falsos, no servidor `titan-app` (5173). Roteiro:
  1. Desligado: Ouvir lê sem parar.
  2. Em cada frase: para, abre Repita; Continuar lê a próxima e abre de novo; frase curta passa direto.
  3. Ouvir de novo e Devagar tocam só a frase; Falar corta a voz.
  4. Fechar segue a leitura sem painel; parar e tocar em Ouvir volta a parar.
  5. Perguntas por parágrafo: uma chamada por bloco; Continuar segue; com erro da IA, a mensagem e Continuar aparecem.
  6. Fechar durante a espera da IA: nada reabre.
  7. Última frase: Continuar encerra, sem erro no console.
  8. Com painel aberto, tocar noutra frase, trocar de parte ou parar a voz fecha o painel.
  9. Em silêncio: marcar no meio do texto, Repetir esta e Responder aqui valem para ela; fechar não liga a voz.
  10. Largura de 375 px e tema escuro: barra e painel sem corte.
- [ ] **Step 6:** Apagar a prévia, repetir o Step 4 e fazer o commit `Praticar no texto: barra Parar, Repetir esta e Responder aqui`

### Task 5: Publicar e registrar

- [ ] **Step 1:** Conferir no site local com login: um vídeo (Repita e Sua vez iguais a antes) e um texto (Criar card aparece na Biblioteca com origem Texto). A nota da fala precisa do microfone do usuário: pedir que ele confirme.
- [ ] **Step 2:** Publicar no Firebase Hosting como descrito no HANDOFF.
- [ ] **Step 3:** Atualizar `docs/superpowers/HANDOFF.md`, criar `docs/superpowers/plans/2026-12-23-praticar-texto-ledger.md`, commit e `git push origin main`.
