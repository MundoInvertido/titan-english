# Leitor de textos e grifo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colar um texto, lê-lo em parágrafos, grifar trechos e ver tradução e exemplos gerados pelo Gemini, tudo guardado e sincronizado.

**Architecture:** Lógica pura em `src/domain/texts.mjs` e `src/domain/gemini-format.mjs` (testadas com `node --test`); acesso ao Firestore em `src/data/texts.ts`; chamada ao Gemini em `src/data/gemini.ts` (Firebase AI Logic); telas em `src/screens/Study.tsx` (lista + leitor).

**Tech Stack:** React 19, TypeScript, Firebase 13 (Firestore, AI Logic), `node --test`, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-15-leitor-textos-design.md` (e `2026-12-14-titan-english-design.md`).

## Global Constraints

- Pasta `D:\Sites_titan\Titan_english\app`; git em `D:\Sites_titan\Titan_english`, branch `main`.
- Testes: `cd app && node --test tests/*.test.mjs` (hoje 48). Tipos: `npx.cmd tsc --noEmit`. Build: `npx.cmd vite build`.
- Cada parte de texto ≤ 300000 bytes UTF-8. Parágrafos nunca são alterados depois de gravados.
- Pedido ao Gemini só quando o grifo está `pending`/`error` e por ação do usuário ou no momento de grifar; nunca em laço.
- Interface em português, caixa de frase; mesmas classes visuais (`card`, `btn`, pílulas).
- Ativar o AI Logic no console e publicar são ações do usuário/pedido dele; nunca repetir o token de depuração do App Check.
- Não implementar Preparar nem vídeos.

## Review Focus

- Seleção que cruza parágrafos, ou toca um grifo existente: recusada com aviso, sem gravar.
- Mesmo trecho grifado duas vezes (ou sobreposto): não duplica.
- Gemini devolve JSON inválido, vazio ou com campos faltando: grifo vira `error`, leitor continua funcionando.
- Sem internet ao grifar: grifo salvo `pending` e traduzível depois.
- Texto grande (acima de 300 mil bytes) é dividido em partes sem cortar parágrafo no meio; texto só com espaços é recusado.

---

### Task 1: Lógica pura do texto e do grifo

**Files:** Create `app/src/domain/texts.mjs`; Test `app/tests/texts.test.mjs`.

**Interfaces — Produces:**
- `cleanText(raw: string): string` — remove `![[..]]`, `[[a|b]]`→`b`, `[[a]]`→`a`, `[t](url)`→`t`, `**`, `__`, `_x_`→`x`, prefixo `#`, normaliza quebras de linha
- `splitParagraphs(clean: string): string[]` — por linhas em branco, apara, remove vazios
- `splitParts(paragraphs: string[], maxBytes = 300000): string[][]` — agrupa sem cortar parágrafo; parágrafo maior que o limite vira parte sozinho dividido por frases (`. `, `? `, `! `)
- `normalizeSelection(paragraph: string, start: number, end: number): {start, end, text} | null` — apara espaços e pontuação das pontas; `null` se vazio
- `addsHighlight(existing: {para, part, start, end}[], candidate): boolean` — `false` se sobrepõe a outro do mesmo `part`/`para`
- `segmentsOf(paragraph: string, highlights): {text: string; highlightId?: string}[]` — fatias em ordem, cobrindo o parágrafo inteiro

- [ ] **Step 1: Write the failing tests** (nomes e asserts): `cleanText remove sintaxe do Obsidian` (`'## T\n**a** [[b|c]] _d_'` → `'T\na c d'`); `splitParagraphs ignora linhas vazias`; `splitParts não corta parágrafo e respeita o limite` (parágrafos de 120 mil bytes → 2 por parte; acentos contam em bytes); `splitParts divide parágrafo gigante por frases`; `normalizeSelection apara espaços e pontuação e recusa vazio`; `addsHighlight recusa sobreposição e aceita adjacente`; `segmentsOf cobre o parágrafo inteiro com e sem grifos`; `texto só com espaços resulta em nenhum parágrafo`.
- [ ] **Step 2: Run** `node --test tests/texts.test.mjs` — Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** as funções acima em `texts.mjs` (bytes via `new TextEncoder().encode(s).length`).
- [ ] **Step 4: Run** `node --test tests/*.test.mjs` — Expected: todos passam.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Lógica pura de textos e grifos"`.

---

### Task 2: Formato e pedido do Gemini

**Files:** Create `app/src/domain/gemini-format.mjs`, `app/src/data/gemini.ts`; Test `app/tests/gemini-format.test.mjs`.

**Interfaces — Produces:**
- `buildTranslationPrompt(expression: string, context: string): string` — pede, em português, tradução da expressão **no sentido da frase** e 3 exemplos curtos em inglês com tradução; resposta só em JSON `{"translation": string, "examples": [{"en": string, "pt": string}]}`
- `parseTranslation(text: string): {translation: string; examples: {en: string; pt: string}[]} | null` — aceita JSON dentro de cercas ```` ``` ````; `null` se inválido, sem `translation`, ou sem nenhum exemplo válido; limita a 3 exemplos e a 300 caracteres por campo
- `translateHighlight(expression, context): Promise<ReturnType<typeof parseTranslation>>` (em `data/gemini.ts`): usa `getAI(app, {backend: new GoogleAIBackend()})` e `getGenerativeModel` com o modelo `GEMINI_MODEL`; lança `Error` com mensagem em português para sem cota/sem rede/resposta inválida

- [ ] **Step 1: Write the failing tests:** `parseTranslation aceita JSON puro e JSON em cerca`; `recusa texto sem JSON, sem translation e exemplos vazios`; `limita a 3 exemplos e corta campos longos`; `buildTranslationPrompt contém a expressão e a frase`.
- [ ] **Step 2: Run** `node --test tests/gemini-format.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement** o formato; em `gemini.ts` conferir na documentação do Firebase AI Logic o nome do modelo gratuito atual e usá-lo em `GEMINI_MODEL`; registrar a escolha no ledger.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs` e `npx.cmd tsc --noEmit` — Expected: passam, tipos limpos.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Formato e pedido de tradução do Gemini"`.

---

### Task 3: Dados de textos e grifos

**Files:** Create `app/src/data/texts.ts`; Modify `app/src/data/backup-format.mjs`, `backup.ts`, `app/src/main.tsx`; Test `app/tests/backup.test.mjs`.

**Interfaces:**
- Consumes: `cleanText`, `splitParagraphs`, `splitParts`, `addsHighlight` (Task 1); `translateHighlight` (Task 2); `createDeck` (`data/decks.ts`).
- Produces (`data/texts.ts`): tipos `TextDoc`, `Highlight`; `watchTexts(cb)`, `watchHighlights(cb)` (todos os grifos ativos); `loadParts(textId): Promise<string[][]>`; `createText(title: string, raw: string): Promise<string>` (rejeita título vazio e texto sem parágrafos; cria baralho `text`, texto e partes em lotes); `saveReadPos(textId, {part, para})`; `addHighlightTo(text: TextDoc, part, para, start, end, paragraph, existing): Promise<string>` (valida com `normalizeSelection`/`addsHighlight`, grava `pending`, depois chama `translateHighlight` e grava `done`/`error`); `retranslate(highlightId)`; `removeHighlight(id)` (marca `deleted`); `deleteText(id)` (marca `deleted`, baralho segue existindo).
- Backup: `buildBackupJson`/`parseBackup` carregam `texts` (com `parts`) e `highlights`; arquivos antigos continuam válidos (listas vazias).

- [ ] **Step 1: Write the failing test** em `backup.test.mjs`: `backup antigo sem texts/highlights traz listas vazias; novo preserva`.
- [ ] **Step 2: Run** `node --test tests/backup.test.mjs` — Expected: FAIL.
- [ ] **Step 3: Implement** `texts.ts` e o backup (`downloadBackup` lê `texts` + subcoleção `parts` e `highlights`; `restoreBackup` grava; modo `import` pula existentes). `main.tsx`: estados `texts`, `highlights` via os `watch*`.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs` e `npx.cmd tsc --noEmit` — Expected: passam.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Dados de textos e grifos"`.

---

### Task 4: Telas Estudar: lista, novo texto e leitor

**Files:** Create `app/src/screens/Study.tsx`, `app/src/screens/Reader.tsx`; Modify `app/src/main.tsx` (rotas `#/estudar` e `#/estudar/<textId>`), `app/src/styles.css`.

**Interfaces — Consumes:** `data/texts.ts` (Task 3), `segmentsOf`, `normalizeSelection` (Task 1). **Produces:** `Study({texts, decks})` e `Reader({text, highlights})`.

- [ ] **Step 1: Implement `Study.tsx`:** lista de textos (título, nº de grifos, "Continuar") e formulário "Novo texto" (título + caixa de texto + botão Salvar, com o aviso de privacidade do Gemini); estado vazio "Cole seu primeiro texto para começar."; apagar texto com `confirm`.
- [ ] **Step 2: Implement `Reader.tsx`:** parágrafos com grifos destacados (`<mark>`); ao soltar a seleção dentro de um parágrafo, mostra o botão **Grifar** (calcula `start/end` no parágrafo); seleção que cruza parágrafos mostra aviso; painel lateral (embaixo no celular) do grifo aberto: expressão, tradução, exemplos, estados `pending` ("Traduzindo…"), `error` (botão "Traduzir de novo"), links **Google Tradutor** (`https://translate.google.com/?sl=en&tl=pt&text=<trecho>`) e **Context Reverso** (`https://context.reverso.net/translation/english-portuguese/<trecho>`), e **Remover grifo**; lista "Grifos deste texto"; posição de leitura salva com `saveReadPos` (ao rolar, com intervalo mínimo) e retomada ao abrir.
- [ ] **Step 3: Verify:** `npx.cmd tsc --noEmit`, testes, `npx.cmd vite build`; conferir no navegador com prévia temporária sem login (texto de exemplo, grifo simulado, celular) e apagar a prévia depois.
- [ ] **Step 4: Commit** `git add -A && git commit -m "Estudar: lista de textos e leitor com grifo"`.

---

### Task 5: Ativar o Gemini e publicar (só com o usuário)

- [ ] **Step 1:** Guiar o usuário a ativar o Firebase AI Logic (Gemini Developer API, plano gratuito) no console e confirmar que o App Check cobre o serviço; sem inserir chaves por ele.
- [ ] **Step 2:** Com o OK do usuário: `npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164` (em `app`) e `git push origin main`.
- [ ] **Step 3:** Usuário cola um texto curto, grifa uma expressão e confere tradução e exemplos; testar também sem internet (grifo `pending`).
- [ ] **Step 4:** Atualizar ledger (`2026-12-15-leitor-textos-ledger.md`) e a tabela de etapas da spec.
