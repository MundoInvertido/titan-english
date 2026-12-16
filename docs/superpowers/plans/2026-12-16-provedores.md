# Provedores e tradução ao selecionar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tradução imediata da seleção no leitor e IA configurável (com chave do usuário) ao grifar.

**Architecture:** Lógica pura em `src/domain/providers.mjs` e `src/domain/quick-translate.mjs` (com `fetch` injetável, testadas com `node --test`); dados em `src/data/providers.ts` e `src/data/llm.ts`; telas em `Settings.tsx` e `Reader.tsx`.

**Tech Stack:** React 19, TypeScript, Firebase 13, `fetch`, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-16-provedores-design.md`.

## Global Constraints
- Pasta `D:\Sites_titan\Titan_english\app`; git na raiz, branch `main`. Testes: `node --test tests/*.test.mjs` (hoje 61); `npx.cmd tsc --noEmit`; `npx.cmd vite build`.
- Nunca gravar, registrar no console ou incluir em mensagem de erro o valor de uma chave; nunca digitar chaves no lugar do usuário.
- Uma tentativa por serviço, sem repetição em laço. Seleção ≤ 1000 caracteres; MyMemory ≤ 500 bytes; espera de 600 ms.
- Interface em português, caixa de frase. Publicar só com pedido.

## Review Focus
- Google devolve formato inesperado ou bloqueia: cai no MyMemory; os dois falham: mensagem, e grifar continua.
- Seleção muda antes da resposta: resultado antigo não aparece (cadeado mantém o atual).
- Chave vazia ou errada (401): mensagem clara sem a chave.
- URL própria sem `https://`: recusada.
- Resposta da IA fora do formato ou com bloco `<think>`: tratada sem quebrar o leitor.

---

### Task 1: Lógica pura dos provedores
**Files:** Create `app/src/domain/providers.mjs`, `app/src/domain/quick-translate.mjs`; Test `app/tests/providers.test.mjs`, `app/tests/quick-translate.test.mjs`.
**Produces:**
- `PROVIDERS: {id, label, baseUrl, model, needsKey, editableUrl}[]` para `firebase|openai|gemini|openrouter|deepseek|groq|custom` (o `model` é sugestão editável)
- `chatEndpoint(baseUrl): string`; `validateConfig(id, {key, baseUrl, model}): string | null` (mensagem de erro)
- `chatComplete(id, config, prompt, fetchFn = fetch): Promise<string>` — remove `<think>…</think>`; erros 401/403, 429, rede, formato, sem a chave na mensagem
- `parseGoogle(json): string | null`; `parseMyMemory(json): string | null`
- `quickTranslate(text, fetchFn = fetch): Promise<{translation: string; source: 'google'|'mymemory'}>`

- [ ] **Step 1: Write the failing tests** (asserts): `parseGoogle junta os pedaços` (`[[["Olá ","Hello "],["mundo","world"]]]` → `'Olá mundo'`) e recusa formato estranho; `quickTranslate usa MyMemory quando o Google falha`; `quickTranslate não usa MyMemory acima de 500 bytes`; `quickTranslate recusa texto acima de 1000 caracteres sem chamar a rede`; `validateConfig exige chave e https em endereço próprio e aceita http://localhost`; `chatEndpoint não duplica /chat/completions`; `chatComplete manda Authorization só ao endereço do provedor, remove think e não mostra a chave no erro 401`.
- [ ] **Step 2: Run** — Expected: FAIL (módulos não existem).
- [ ] **Step 3: Implement** as assinaturas acima.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs` — Expected: passam.
- [ ] **Step 5: Commit** `Lógica dos provedores e da tradução rápida`.

### Task 2: Dados e roteamento da IA
**Files:** Create `app/src/data/providers.ts`, `app/src/data/llm.ts`; Modify `app/src/data/gemini.ts`, `app/src/data/texts.ts`, `app/src/main.tsx`.
**Consumes:** Task 1; `buildTranslationPrompt`, `parseTranslation`.
**Produces:** `watchProviders(cb)`, `saveProvider(id, config)`, `selectLlm(id)`, `clearKeys()`; tipo `ProvidersDoc`; `translateWithLlm(expression, context, providers)` (`firebase` → `translateHighlight`; outros → `chatComplete` + `parseTranslation`). `Highlight` ganha `quick?: string`; `addHighlightTo(..., quick, providers)` e `retranslate(h, providers)`.
- [ ] **Step 1: Implement** as funções; backup continua sem ler `settings` (conferir `backup.ts`).
- [ ] **Step 2: Run** testes e `tsc` — Expected: passam.
- [ ] **Step 3: Commit** `Provedores sincronizados e IA configurável`.

### Task 3: Telas
**Files:** Create `app/src/screens/Providers.tsx`; Modify `app/src/screens/Settings.tsx`, `Reader.tsx`, `Study.tsx`, `main.tsx`, `styles.css`.
- [ ] **Step 1: `Providers.tsx`** dentro de Ajustes: seletor de provedor; campos chave (`type="password"`, `autocomplete="off"`), URL (só no próprio) e modelo; **Salvar**, **Testar** (traduz "put on an act"), **Apagar chaves**; avisos de segurança e privacidade.
- [ ] **Step 2: `Reader.tsx`:** barra de seleção mostra a tradução rápida (com "Traduzindo…"), **cadeado**, **Copiar** e **Grifar**; resposta antiga é descartada; painel do grifo mostra `quick` quando a IA falhar ou enquanto carrega.
- [ ] **Step 3: Verify** `tsc`, testes, build; prévia temporária sem login (PC e celular) e chamada real ao Google/MyMemory com "hello"; conferir no navegador se o endereço compatível do Gemini aceita CORS (preflight) e registrar no ledger. Apagar a prévia.
- [ ] **Step 4: Commit** `Provedores em Ajustes e tradução ao selecionar`.

### Task 4: Publicação (só com o usuário)
- [ ] Com o OK: `npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164` e `git push origin main`; o usuário testa: selecionar, grifar, configurar um provedor (digitando a chave), e, se quiser a opção Firebase, ativar o AI Logic. Atualizar ledger e spec.
