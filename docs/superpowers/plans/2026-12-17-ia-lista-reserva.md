# IA de texto com lista de reserva — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Ledger: `docs/superpowers/plans/2026-12-17-ia-lista-reserva-ledger.md` com linhas `Ruling:`.

**Goal:** Grifar e Gerar frases tentam os provedores de IA numa lista em ordem e só mostram erro se todos falharem.

**Architecture:** Lógica pura em `domain/providers.mjs` (`initialOrder`, `runChain`, erros com `kind`); `data/llm.ts` passa todo pedido por `runChain`; `screens/Providers.tsx` vira lista como `Voice.tsx`.

**Tech Stack:** React 19, TS, Firestore, node:test.

**Spec:** `docs/superpowers/specs/2026-12-17-modelo-por-tarefa-design.md`

## Global Constraints
- Nunca registrar nem exibir chaves; mensagens de erro nossas, em português.
- Troca de provedor silenciosa; erro na tela só quando todos falham, com a mensagem do último.
- Cota esgotada: provedor fica de lado até mudar o dia local, só na memória da sessão.
- Ordem inicial: `order` salvo; senão `[llm]` e, se `llm !== 'firebase'`, `'firebase'` depois.
- Visual igual a Ajustes > Voz (`voice-provider`, `btn`, `hint`).

## Review Focus
- Lista vazia ou só provedores mal configurados → erro claro "Escolha ao menos um provedor de IA em Ajustes." (Task 1).
- Resposta fora do formato no primeiro → tenta o segundo (Task 2, via `runChain` com tentativa que lança).
- Chave recusada → passa adiante e deixa aviso (Task 1, `notices`).
- Provedor esgotado num dia volta no dia seguinte (Task 1).
- Usuário antigo sem `order` → nada muda para ele além da reserva grátis (Task 1, `initialOrder`).

### Task 1: Lógica pura
**Files:** Modify `app/src/domain/providers.mjs`, `app/tests/providers.test.mjs`
**Interfaces:** Produces
- `chatComplete` lança erros com `kind`: 429 → `'quota'`, 401/403 → `'key'`, demais → `'other'`.
- `initialOrder({llm, order}) → string[]`.
- `runChain(order, configs, attempt: (id) => Promise<T>, state: {exhausted: Map<string,string>, notices: string[]}, day: string) → Promise<{id, value}>`: pula ids desconhecidos, esgotados em `day` e com `validateConfig` ≠ null; `kind === 'quota'` grava `exhausted.set(id, day)`; `kind === 'key'` empurra a mensagem em `notices`; lança `Error` com a mensagem do último erro, ou "Escolha ao menos um provedor de IA em Ajustes." se nenhum foi tentado.
- [ ] Testes: `kind` nos três casos; `initialOrder` (com order, sem order e llm firebase, sem order e llm groq → `['groq','firebase']`); `runChain` devolve o primeiro que funciona, pula esgotado do dia e retoma no dia seguinte, registra aviso de chave, mensagem do último erro, lista vazia. Falham → implementar → passam. Commit.

### Task 2: Pedidos usam a lista
**Files:** Modify `app/src/data/llm.ts`, `app/src/data/gemini.ts`, `app/src/data/providers.ts`
**Interfaces:** Consumes Task 1. Produces `ProvidersDoc.order?: string[]`; `lastLlmNotice() → string`; `askWith(id, config, prompt)` (um provedor só, para o Testar); `translateWithLlm`/`generateWithLlm` com a mesma assinatura, agora com reserva (leitura inválida lança erro `kind: 'other'` para passar ao próximo). `askGemini` marca `kind: 'quota'` na cota.
- [ ] Implementar; `npm test`, `tsc` limpos. Commit.

### Task 3: Ajustes > Provedor de IA em lista
**Files:** Modify `app/src/screens/Providers.tsx`, `app/src/data/providers.ts`
**Interfaces:** Produces `saveProviders(order, configs) → Promise<void>` (grava `order`, `configs` e `llm = order[0] ?? 'firebase'`).
- [ ] Lista com "Usar", ↑ ↓, campos, Testar (por provedor, com `askWith` + `parseTranslation` de "put on an act"), Salvar, Apagar chaves, "Último aviso" e o texto de privacidade atual. Prévia temporária desktop e 375 px, apagar. `npm test`, `tsc`, `vite build`. Commit.
- [ ] Mesclar na `main`, publicar (Hosting + push pelo terminal), atualizar HANDOFF. Commit.
