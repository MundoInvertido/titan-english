# Biblioteca Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a página "Em breve" de `#/biblioteca` por um navegador de cards no estilo do Anki. Ele terá grupos, busca, tabela ordenável, painel de edição, card novo preenchido pela IA, lixeira e ações em grupo.

**Architecture:** A lógica pura fica em `app/src/domain/library.mjs` e é testada com `node --test`. Ela cobre grupos, contagens, busca, ordenação, situação, rótulo da próxima revisão e montagem do card manual. A tela trabalha sobre os `cards` e `decks` que `main.tsx` já mantém em memória, sem leituras novas. As gravações novas ficam em `app/src/data/cards.ts`.

**Tech Stack:** React 19 + TypeScript + Vite, Firebase 13 (Firestore), lucide-react; testes com `node --test tests/*.test.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-19-biblioteca-design.md`

## Global Constraints

- Conversa e textos da tela em português do Brasil.
- Não gastar leituras novas do Firestore ao abrir a Biblioteca: usar só os `cards` e `decks` já carregados.
- Editar um card nunca toca em `srs` nem apaga registros de `reviews`. As regras do Firestore já proíbem apagar reviews.
- Lixeira = `deleted: true`. Apagar de vez só existe dentro da Lixeira, pede `confirm` e remove `cards/<id>` e `audio/<id>`.
- Gravações em lote com `writeBatch`, no máximo 200 operações por lote.
- Visual com as classes e variáveis que já existem em `styles.css` (`.card`, `.btn`, `.btn.primary`, `.btn.quiet`, `.icon`, `.muted`, `.notice`, `.field`, `var(--line)`, `var(--soft)`, `var(--accent)`, `var(--surface-raised)`, `var(--control-radius)`). Nenhuma biblioteca nova.
- Quebras de tela já usadas no projeto: 900px (grupos viram menu) e 700px (tabela vira lista, painel em tela cheia).
- Nunca commitar `app/src/domain/gemini-format.mjs` nem `app/tests/gemini-format.test.mjs`, que pertencem a outra conversa. Commitar só caminhos explícitos e nunca usar `git add -A`.
- Trabalhar em `main`, como em toda a história do projeto. A publicação sai de uma cópia limpa do commit (worktree + junção de `node_modules`), segundo o HANDOFF.

## Review Focus

1. **Card com `deckId` de baralho apagado ou sem `deckId`:** deve contar e aparecer em "Sem baralho", como em `cardsOfDeck`. Coberto na Task 1 (`deck group uses effective deck`).
2. **Card com `srs` inválido ou sem `due`:** não pode derrubar a tela. A situação cai em "novo" se não houver `srs`, e em "agendado" se `due` não for uma data. Coberto na Task 1 (`stageOf tolerates bad srs`).
3. **Busca com acento e maiúsculas, e com os marcadores `**`:** "voce" acha "Você"; "look to" acha "**Look to** Jesus". Coberto na Task 1 (`search ignores accents, case and markers`).
4. **Ações em grupo com mais de 200 cards:** precisam dividir em lotes. Coberto na Task 2 pelo helper `chunks`, testado na Task 1 (`chunks splits by 200`).
5. **Card novo sem expressão, ou expressão que não está na frase:** deve gravar sem `**` e com `expression: null`, sem erro. Coberto na Task 1 (`manualCard without expression`).

---

### Task 1: Lógica pura da Biblioteca

**Files:**
- Create: `app/src/domain/library.mjs`
- Test: `app/tests/library.test.mjs`

**Interfaces:**
- Consumes: `isDue` de `domain/scheduler.mjs`; `NO_DECK`, `NO_DECK_TITLE` de `domain/decks.mjs`; `markExpression` de `domain/prepare.mjs`.
- Produces:
  - `type Group = {kind:'all'} | {kind:'deck', id:string} | {kind:'stage', id:'new'|'due'|'learning'|'scheduled'} | {kind:'origin', id:'text'|'video'|'obsidian'|'manual'} | {kind:'noAudio'} | {kind:'trash'}` (doc em JSDoc).
  - `stageOf(card, now): 'new'|'due'|'learning'|'scheduled'`: `new` sem `srs` ou com `state 0`; `due` com `due <= now`; `learning` com `state 1` ou `3`; senão `scheduled`. Uma `due` inválida cai em `scheduled`.
  - `originOf(card): 'text'|'video'|'obsidian'|'manual'`:
    - `video` se o card tem `video` ou `source` começa com "Vídeo:";
    - `text` se `source` começa com "Texto:";
    - `manual` se `source === 'Manual'`;
    - `obsidian` nos demais casos.
  - `deckOf(card, decks): string`: o `deckId` se for de um baralho vivo, senão `NO_DECK`.
  - `deckTree(decks): {id, title, depth}[]`: baralhos vivos em ordem alfabética pt-BR, cada filho logo abaixo do pai (`parentId`), e "Sem baralho" no fim.
  - `deckIdsUnder(decks, id): Set<string>`: o baralho e todos os descendentes.
  - `matches(card, query): boolean`: procura em `front`, `back`, `expression` e `ipa`, sem acento, sem diferenciar maiúsculas e ignorando `*` e `_`. Uma busca vazia aceita tudo.
  - `filterCards(cards, decks, group, query, now): Card[]`: o grupo `trash` mostra só os apagados; todos os outros grupos excluem os apagados.
  - `groupCounts(cards, decks, now): {all, trash, noAudio, decks: Record<id,number>, stage: Record<stage,number>, origin: Record<origin,number>}`. A contagem de cada baralho inclui os descendentes.
  - `sortCards(list, key: 'front'|'back'|'deck'|'due'|'created', dir: 1|-1, decks): Card[]`. A ordem por data põe os novos depois dos agendados; a ordem por texto ignora os marcadores e usa `localeCompare('pt-BR')`.
  - `dueLabel(card, now): string`: devolve "novo", "hoje", "amanhã" ou "em N d", contando a diferença por dia do calendário local.
  - `manualCard(input: {front, expression, back, ipa, pronunciation, notes, deckId}, now, id): Card`:
    - `source: 'Manual'`, `audio: false`, `audioPending: true`, `deleted: false` e sem `srs`;
    - a frente recebe `markExpression` se a expressão existir e a frente ainda não tiver `**`;
    - a expressão vazia vira `null`;
    - o IPA ganha barras se não tiver.
  - `newCardId(random = Math.random): string`, no formato `m-<base36 de Date.now()>-<6 chars>`.
  - `chunks(list, size = 200): T[][]`.

- [ ] **Step 1: Write the failing tests** in `app/tests/library.test.mjs` (usar `node:test` e `assert/strict`, no estilo de `tests/decks.test.mjs`). Os testes, com os valores exatos:
  - `stageOf`:
    - `{}` → 'new';
    - `srs:{state:0,due:...}` → 'new';
    - `state:2` com due ontem → 'due';
    - `state:1` com due em 1h → 'learning';
    - `state:2` com due em 3 dias → 'scheduled'.
  - `stageOf tolerates bad srs`: `srs:{state:2,due:'x'}` → 'scheduled', sem lançar erro.
  - `originOf`:
    - `source:'Texto: Sermão'` → 'text';
    - `source:'Vídeo: X'` → 'video';
    - `{source:'Texto: X', video:{id:'a',t:1}}` → 'video';
    - `'Manual'` → 'manual';
    - `'Obsidian nota'` → 'obsidian'.
  - `deck group uses effective deck`: com os baralhos `[{id:'a'},{id:'b',deleted:true}]`, um card em 'b' e outro sem `deckId` entram em `{kind:'deck',id:NO_DECK}`, e `groupCounts(...).decks[NO_DECK] === 2`.
  - `deck group includes descendants`: com `a` pai de `a1`, um card em `a1` entra em `{kind:'deck',id:'a'}`, `counts.decks.a === 1` e `deckTree` dá `a1` com `depth 1` logo depois de `a`.
  - `search ignores accents, case and markers`: "voce" acha a frente "Você **foi**"; "look to" acha "**Look to** Jesus"; "zzz" não acha.
  - `trash only in trash group`: um card apagado fica fora de `{kind:'all'}`, dentro de `{kind:'trash'}`, e as contagens dão `all` sem ele e `trash === 1`.
  - `noAudio`: `audio:false` entra e `audio:true` não.
  - `sortCards`: por 'front' com `dir 1` ignora `**` ("**b**" fica depois de "a"); por 'due' põe o novo no fim com `dir 1`.
  - `dueLabel`: sem `srs` → "novo"; due há 2h → "hoje"; due amanhã às 10h → "amanhã"; due em 6 dias → "em 6 d".
  - `manualCard with expression`:
    - entrada: front "I plead with you.", expression "plead", ipa "aɪ pliːd", deckId 'a';
    - resultado: front "I **plead** with you.", ipa "/aɪ pliːd/", source 'Manual', audioPending true, sem `srs`.
  - `manualCard without expression`: expression "" → `expression === null` e a frente fica igual; expression "xyz" (fora da frase) → a frente fica igual.
  - `chunks splits by 200`: 450 itens viram lotes de 200, 200 e 50.

- [ ] **Step 2: Run to verify it fails**
  Run: `cd app && node --test tests/library.test.mjs`
  Expected: FAIL com "Cannot find module" para `../src/domain/library.mjs`.

- [ ] **Step 3: Implement `app/src/domain/library.mjs`** com as funções do bloco Interfaces. O cabeçalho é um comentário curto: "Biblioteca: grupos, busca e ordenação dos cards. Funções puras (sem Firestore)." Para tirar os acentos, usar `normalize('NFD').replace(/\p{Diacritic}/gu, '')`.

- [ ] **Step 4: Run to verify it passes**
  Run: `cd app && npm test 2>&1 | grep -E "^ℹ (pass|fail)"`
  Expected: `fail 0`, com o total de antes (221) mais os testes novos.

- [ ] **Step 5: Commit**
  ```bash
  git add -- app/src/domain/library.mjs app/tests/library.test.mjs
  git commit -m "Biblioteca: grupos, busca, ordenação e card manual (lógica pura)" -- app/src/domain/library.mjs app/tests/library.test.mjs
  ```

### Task 2: Gravações em `data/cards.ts`

**Files:**
- Modify: `app/src/data/cards.ts`

**Interfaces:**
- Consumes: `chunks`, `manualCard` (Task 1).
- Produces, todas `Promise<void>`:
  - `createCard(card: Card)`: `setDoc` com o `id` do card;
  - `moveCards(ids: string[], deckId: string)`: `deckId` e `updatedAt`;
  - `trashCards(ids: string[])`: `deleted: true`;
  - `restoreCards(ids: string[])`: `deleted: false`;
  - `purgeCards(ids: string[])`: `batch.delete` do card e de `audioDoc(id)`;
  - `redoAudio(id: string)`: `audio: false`, `audioPending: true`, `audioClaim: deleteField()` e `batch.delete(audioDoc(id))`, num só lote.
  - As de vários cards usam `chunks(ids)` e um `writeBatch` por lote.
  - `softDelete` e `restoreCard` continuam como estão.

- [ ] **Step 1: Implement** as funções acima. Os imports novos vêm de `firebase/firestore`: `setDoc` já existe; `writeBatch` e `deleteField` se faltarem.
- [ ] **Step 2: Verify types**
  Run: `cd app && npx.cmd tsc --noEmit`
  Expected: sem saída (exit 0).
- [ ] **Step 3: Commit**
  ```bash
  git add -- app/src/data/cards.ts
  git commit -m "Biblioteca: gravar card manual, mover, lixeira, apagar de vez e refazer áudio" -- app/src/data/cards.ts
  ```

### Task 3: Tela da Biblioteca — grupos, busca, tabela e seleção

**Files:**
- Create: `app/src/screens/Library.tsx`
- Modify: `app/src/main.tsx` (trocar `<Soon />` da rota `biblioteca` por `<Library cards={cards} decks={decks ?? []} providers={providers} />`)
- Modify: `app/src/styles.css` (bloco novo `.lib-*`)

**Interfaces:**
- Consumes:
  - da Task 1: `filterCards`, `groupCounts`, `sortCards`, `deckTree`, `deckOf`, `dueLabel`;
  - da Task 2: `moveCards`, `trashCards`, `restoreCards`, `purgeCards`;
  - `Marked` de `screens/Review.tsx`.
- Produces: `export function Library({cards, decks, providers}: {cards: Card[]; decks: Deck[]; providers: ProvidersDoc})`. O painel do card (Task 4) fica no mesmo arquivo, como `CardPanel`.

- [ ] **Step 1: Montar a tela**, segundo a seção "Como fica a tela" do desenho:
  - **Topo:** `input` de busca (rótulo acessível "Buscar cards") e `btn primary` "+ Novo card", que abre o painel no modo novo.
  - **Grupos:** `<nav aria-label="Grupos">` com quatro seções: Baralhos (de `deckTree`, recuo por `depth`), Situação (Novos, Para hoje, Em aprendizagem, Agendados), Origem (Textos, Vídeos, Importados do Obsidian, Manual) e Outros (Sem áudio, Lixeira). Cada item é um `button` com a contagem; o item ativo tem `aria-current="true"`.
  - **Tabela** (`.deck-table`, reaproveitada):
    - colunas Frente (`Marked`), Tradução, Baralho e Próxima, com títulos clicáveis que alternam a ordem;
    - a ordem inicial é por `created` com `dir -1`;
    - mostra 100 linhas e um `btn quiet` "Mostrar mais (N)".
  - **Seleção:**
    - clique abre o card no painel;
    - Ctrl/⌘ + clique alterna a marcação;
    - Shift + clique marca o intervalo;
    - uma caixinha por linha faz o mesmo no celular.
  - **Barra de ações em grupo** (aparece com 1 ou mais marcados):
    - "N selecionados", "Mover para…" (`select` com `deckTree`) e "Lixeira";
    - no grupo Lixeira: "Restaurar" e "Apagar de vez", com `confirm('Apagar de vez N cards? Isso não pode ser desfeito.')`.
  - **Desfazer:** depois de "Lixeira", um `.notice` "N cards na lixeira. [Desfazer]" por 8 segundos; Desfazer chama `restoreCards`.
  - **Erros:** gravações que falham mostram a mensagem em `.notice` com `role="alert"`.
  - **Lista vazia:** "Nenhum card neste grupo." ou "Nenhum card encontrado para "<busca>"."
- [ ] **Step 2: CSS.** O bloco `.lib-*` em `styles.css` tem:
  - `.lib` em grid `220px 1fr 340px`;
  - em ≤900px, grupos dentro de `<details>` com resumo "Grupos ▾" e grid `1fr`;
  - em ≤700px, a tabela vira lista (esconder as colunas Baralho e Próxima, tradução embaixo da frente) e o painel fica `position: fixed; inset: 0` com "← Voltar".
  - Usar só as variáveis existentes.
- [ ] **Step 3: Verify**
  Run: `cd app && npx.cmd tsc --noEmit && npm test 2>&1 | grep -E "^ℹ fail"`
  Expected: tsc sem saída; `ℹ fail 0`.
- [ ] **Step 4: Commit**
  ```bash
  git add -- app/src/screens/Library.tsx app/src/main.tsx app/src/styles.css
  git commit -m "Biblioteca: grupos, busca, tabela ordenável e ações em grupo" -- app/src/screens/Library.tsx app/src/main.tsx app/src/styles.css
  ```

### Task 4: Painel do card — editar, ouvir, refazer áudio, mover, lixeira e card novo

**Files:**
- Modify: `app/src/screens/Library.tsx` (função `CardPanel`)
- Modify: `app/src/styles.css` (se faltar algo do painel)

**Interfaces:**
- Consumes:
  - `saveCardText`, `createCard`, `redoAudio`, `moveCards`, `trashCards`, `restoreCards` e `purgeCards` de `data/cards.ts`;
  - `manualCard` e `newCardId` da Task 1;
  - `generateWithLlm` de `data/llm.ts`, com a assinatura `(expression, context, sentences, newCount, providers) => Promise<{items:{pt,pron,ipa,notes}[]}>`;
  - `CardPlayer` de `screens/CardPlayer.tsx`.
- Produces: `CardPanel({card, decks, providers, mode: 'edit'|'new', defaultDeckId, onClose, onCreated(id)})`.

- [ ] **Step 1: Modo editar:**
  - **Campos** (`.prep-lab`, como em Preparar): Frente, Tradução, Expressão, IPA, Pronúncia e Dicas, todos com estado local.
  - **Salvar:** no `onBlur`, se o valor mudou, chama `saveCardText(id, {campo})`. Mostra "Salvo" discreto, ou o erro.
  - **Trocar de card:** a `key={card.id}` reinicia o estado.
  - **Ouvir:** `CardPlayer card={card}`.
  - **Refazer áudio:** `btn quiet` que chama `redoAudio` e diz "O áudio novo entra na fila da voz."
  - **Baralho:** `select` com `moveCards([id], deckId)`.
  - **Lixeira:** `trashCards([id])` mais o Desfazer da Task 3.
  - **Card na lixeira:** "Restaurar" e "Apagar de vez", com `confirm`.
  - **Rodapé:** origem (`source`) e próxima revisão (`dueLabel`), como texto `.muted`.
- [ ] **Step 2: Modo novo:**
  - **Campos:** Frente (frase em inglês), Expressão (opcional), Baralho (começa em `defaultDeckId`, ou "Sem baralho"), Tradução, IPA, Pronúncia e Dicas.
  - **Preencher com IA:** `btn mark` que, com a frente preenchida, chama `generateWithLlm(expressão || frente, frente, [frente], 0, providers)` e põe `items[0]` em Tradução, IPA, Pronúncia e Dicas. Enquanto espera: "Preenchendo…" com o botão desativado. Se falhar: `.notice role="alert"` com a mensagem, e os campos continuam editáveis.
  - **Salvar:** `btn primary`, ativo só com frente e tradução. Chama `createCard(manualCard({...}, Date.now(), newCardId()))` e depois `onCreated(id)`, que limpa o formulário para o próximo card e mostra "Card criado." com um link "Abrir".
- [ ] **Step 3: Verify**
  Run: `cd app && npx.cmd tsc --noEmit && npx.cmd vite build >/dev/null && npm test 2>&1 | grep -E "^ℹ fail"`
  Expected: tsc sem saída, build ok e `ℹ fail 0`.
- [ ] **Step 4: Commit**
  ```bash
  git add -- app/src/screens/Library.tsx app/src/styles.css
  git commit -m "Biblioteca: painel do card, card novo com IA e lixeira" -- app/src/screens/Library.tsx app/src/styles.css
  ```

### Task 5: Publicar, conferir no site real e atualizar o HANDOFF

**Files:**
- Modify: `docs/superpowers/HANDOFF.md` (Biblioteca pronta: o que faz, onde está a lógica, armadilhas)

- [ ] **Step 1: Publicar** a partir de uma cópia limpa do commit:
  1. `git worktree add` em `D:\Sites_titan\_titan_lib_deploy`, mais a junção de `app\node_modules`;
  2. `npm test`, `tsc --noEmit`, `vite build` e `firebase-tools deploy --only hosting --project titan-english-85164`, rodando em segundo plano;
  3. `git push origin main` na aba de terminal c2.
  Expected: "Hosting URL: https://titan-english-85164.web.app", e o push mostra `main -> main`.
- [ ] **Step 2: Conferir no site real** (atualizar o service worker e recarregar), em `#/biblioteca`:
  - as contagens batem com Revisar (total e novos);
  - buscar "Jesus" acha os cards do sermão;
  - ordenar por Próxima funciona;
  - editar a tradução de um card de teste e recarregar mostra o valor salvo;
  - criar um card manual com "Preencher com IA" no baralho do sermão;
  - mandar esse card para a lixeira, desfazer, mandar de novo e apagar de vez;
  - com a tela estreita (resize para 375×812), os grupos viram menu e o painel abre em tela cheia.
- [ ] **Step 3: Limpar a cópia:** `cmd /c rmdir` na junção, depois `git worktree remove --force` ou `Remove-Item -Recurse -Force`, e por fim tirar o ReadOnly de `.git/worktrees/_titan_lib_deploy` e apagar a pasta.
- [ ] **Step 4: Commit do HANDOFF**
  ```bash
  git add -- docs/superpowers/HANDOFF.md
  git commit -m "HANDOFF: Biblioteca pronta" -- docs/superpowers/HANDOFF.md
  ```
