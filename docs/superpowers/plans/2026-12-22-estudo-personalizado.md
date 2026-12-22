# Estudo personalizado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sessões de estudo fora da fila do dia, no estilo do Custom Study do Anki, estudadas na tela de Revisão, com as respostas contando por padrão ou com o modo "Só treinar".

**Architecture:** Funções puras em `app/src/domain/custom-study.mjs` escolhem os cards e conduzem a sessão. A sessão fica no `localStorage`, com um pequeno módulo `app/src/data/custom-study.ts` que lê, grava e avisa as telas. Uma janela (`<dialog>`) monta a sessão. A Revisão ganha um modo de sessão na rota `#/revisar/personalizado`. Os logs de resposta da sessão levam `custom: true`, e `buildQueue` deixa de contá-los nos limites do dia.

**Tech Stack:** React 19 + TS + Vite, Firebase 13 (Firestore), ts-fsrs, lucide-react, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-estudo-personalizado-design.md`

## Global Constraints

- Textos da interface em português do Brasil, no tom das telas atuais.
- Rótulos exatos:
  - "Estudo personalizado";
  - "Só treinar (não mudar o agendamento)";
  - "N cards nesta sessão";
  - "Começar" e "Cancelar";
  - "Estudar estes cards";
  - "Encerrar" e "Continuar";
  - "Errei" e "Acertei";
  - "Sessão concluída: N cards estudados";
  - "Volta em N min";
  - "Trocar a sessão atual (N restantes)?";
  - "Estudo personalizado em andamento: N restantes";
  - aviso do Adiantar: "Revisar antes da hora fixa menos. Use em véspera de prova, não todo dia."
- Tipos, padrões e faixas:

  | Tipo | Campo | Padrão | Faixa |
  |---|---|---|---|
  | moreNew | count | 10 | 1–200 |
  | moreReview | count | 50 | 1–500 |
  | forgotten | days | 1 | 1–14 |
  | ahead | days | 1 | 1–30 |
  | byState | count | 50 | 1–500 |
  | Biblioteca | count | 200 | 1–500 |

- Chave do `localStorage`: `titan.customStudy`. Só uma sessão por vez.
- No "Só treinar", nada é gravado no Firestore.
- Nenhum card muda de baralho. Cards na lixeira nunca entram.
- Commits só por caminho explícito; nunca `git add -A`. Não tocar em `gemini-format.*`. Os commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Teste: `cd app && node --test tests/*.test.mjs`. Tipos: `npx.cmd tsc -b`.

## Review Focus

1. **Card apagado ou na lixeira durante a sessão:** some da sessão, sem erro e sem contar como restante. Teste em `sessionNext` na Task 2.
2. **Sessão corrompida ou de formato antigo no `localStorage`:** `loadSession()` devolve `null` e o app segue normal. Teste de `parseSession` na Task 2; `loadSession` na Task 3 só a chama.
3. **Card que vira "aprendendo" com vencimento em 1 min:** a sessão espera, mostra "Volta em", e o card volta ao vencer. Teste na Task 2.
4. **"Errei" no último card do treino:** o card volta e é mostrado de novo, e a sessão não termina sozinha. Teste na Task 2.
5. **Logs antigos sem `custom` continuam contando nos limites; logs com `custom: true` não.** Teste na Task 1.

---

### Task 1: Respostas da sessão fora dos limites do dia

**Files:**
- Modify: `app/src/domain/queue.mjs`
- Modify: `app/src/data/cards.ts` (`answerCard`, `ReviewLog`)
- Test: `app/tests/queue.test.mjs`

**Interfaces:**
- Produces:
  - `answerCard(card, answer, options = {}, now = Date.now(), custom = false): Promise<void>`. Com `custom` verdadeiro, o log gravado ganha `custom: true`.
  - `ReviewLog.custom?: boolean`.

- [ ] **Step 1: Write the failing test** em `tests/queue.test.mjs`:

```js
test('respostas do estudo personalizado não gastam os limites do dia', () => {
  const cards = Array.from({length: 4}, (_, i) => fresh('n' + i, 'e' + i));
  const custom = [{day: today, cardId: 'x1', wasNew: true, custom: true}, {day: today, cardId: 'x2', wasNew: true, custom: true}];
  assert.equal(buildQueue(cards, custom, {newLimit: 3}, NOW).length, 3);
  const old = [{day: today, cardId: 'x1', wasNew: true}];
  assert.equal(buildQueue(cards, old, {newLimit: 3}, NOW).length, 2);
});
```

- [ ] **Step 2: Run it.** Run: `cd app && node --test tests/queue.test.mjs`. Expected: FAIL (1 instead of 3).
- [ ] **Step 3: Implement.** In `buildQueue`, skip logs with `log.custom` in the counting loop. In `answerCard`, write `custom ? {...result.log, custom: true} : result.log`. Add `custom?: boolean` to `ReviewLog`.
- [ ] **Step 4: Run.** Run: `cd app && node --test tests/*.test.mjs && npx.cmd tsc -b`. Expected: all pass, no type errors.
- [ ] **Step 5: Commit** `app/src/domain/queue.mjs app/src/data/cards.ts app/tests/queue.test.mjs` with the message "Estudo personalizado: respostas da sessão fora dos limites do dia".

### Task 2: Lógica pura da sessão

**Files:**
- Create: `app/src/domain/custom-study.mjs`
- Test: `app/tests/custom-study.test.mjs`

**Interfaces:**
- Consumes:
  - `cardsOfDeck`, `deckQueue` from `domain/decks.mjs`;
  - `isDue` from `domain/scheduler.mjs`;
  - the log field `custom` from Task 1.
- Produces:
  - `CUSTOM_KINDS = {moreNew: {field: 'count', def: 10, min: 1, max: 200}, moreReview: {field: 'count', def: 50, min: 1, max: 500}, forgotten: {field: 'days', def: 1, min: 1, max: 14}, ahead: {field: 'days', def: 1, min: 1, max: 30}, byState: {field: 'count', def: 50, min: 1, max: 500}}`.
  - `scopeCards(cards, decks, deckId: string|null): Card[]`. `null` means every card not in the trash; otherwise `cardsOfDeck`.
  - `customCandidates(kind, params, ctx): string[]`:
    - `params` is `{count?, days?, state?: 'new'|'due'|'all'}`;
    - `ctx` is `{cards, decks, reviews, options, now, deckId, random = Math.random}`;
    - each kind follows the spec table: moreNew/moreReview skip the ids in `deckQueue(...)` for the same scope; forgotten uses logs with `answer === 'veryHard'` and `Date.parse(reviewedAt) >= now - days*DAY`, newest first, no repeats; ahead uses `due > now && due <= now + days*DAY && state !== 0`, by due; byState 'all' is shuffled with `ctx.random` (Fisher–Yates);
    - the field value is clamped to the kind's range;
    - the result is limited to `count` when the kind has one.
  - `newSession({title, scope, kind, train, cardIds}, now, id): Session`, where `Session = {id, title, scope: string|null, kind, train: boolean, cardIds: string[], answered: string[], createdAt: number}`. `scope` is the deckId, `null` for every deck, or `'biblioteca'`. `kind` is `'library'` for the Biblioteca.
  - `sessionNext(session, cards, now): {card: Card|null, remaining: number, waitUntil: number|null}`:
    - only live cards (present and not deleted) count;
    - counted mode: the card is the answered cards in state 1/3 that are already due (by due), then the unanswered cards in `cardIds` order. `remaining` = those + answered cards in state 1/3 that are not due yet. `waitUntil` = the smallest due of the waiting cards, only when `card` is null;
    - train mode: only the unanswered cards.
  - `markAnswered(session, cardId): Session`, without repeats.
  - `trainAnswer(session, cardId, right: boolean): Session`:
    - right → `markAnswered`;
    - wrong → moves the id in `cardIds` to just after the third unanswered id that follows it, or to the end if fewer remain.
  - `parseSession(raw: string|null): Session|null`. It returns `null` for invalid JSON, a missing field, or a wrong type.

- [ ] **Step 1: Write the failing tests** in `tests/custom-study.test.mjs`. Reuse the helpers `NOW`, `D`, `H`, `iso` and `srs(state, due)` from `library.test.mjs`. Decks have two decks `a` and `b`; cards use `deckId`.
  - `scopeCards`: `null` leaves out the trash; `'a'` returns only cards from deck a.
  - `moreNew`:
    - with `options.newLimit: 2` and 5 new cards in deck a, `customCandidates('moreNew', {count: 10}, …)` returns the 3 new cards that are not in the queue;
    - `{count: 1}` returns 1;
    - `{count: 999}` is clamped to 200 (check with `CUSTOM_KINDS.moreNew.max`).
  - `moreReview`: with `reviewLimit: 1` and 3 overdue review cards, it returns 2, most overdue first.
  - `forgotten`:
    - a log with veryHard 2 h ago enters with `days: 1`; one from 3 days ago does not;
    - a log with `answer: 'hard'` does not enter;
    - a card with two veryHard logs appears once.
  - `ahead`: a state-2 card due in +12 h enters with `days: 1`; one due in +3 days does not; a new card does not.
  - `byState`:
    - `'new'` returns only cards without srs or with state 0;
    - `'due'` returns due cards of any state except new;
    - `'all'` with `random: () => 0` returns every card of the scope in a deterministic order, and `count` limits it.
  - `sessionNext`:
    - counted: after `markAnswered` of a card whose srs now has `state: 1` and `due: NOW + 60000`, `card` is the next unanswered card. With no unanswered cards left, `card === null`, `remaining === 1`, `waitUntil === NOW + 60000`. At `NOW + 60000`, the card comes back;
    - a card with `deleted: true` in `cardIds` does not count in `remaining`;
    - a card whose id no longer exists is ignored.
  - `trainAnswer`:
    - wrong on `['a','b','c','d','e']` with `a` → `['b','c','d','a','e']`;
    - wrong on the last unanswered card leaves it pending, and `sessionNext` returns it;
    - right removes it, and with none left `card === null && remaining === 0`.
  - `parseSession`: `null`, `'x'`, `'{}'` and a session with `cardIds: 'a'` → `null`; a valid session goes round-trip unchanged.
- [ ] **Step 2: Run them.** Run: `cd app && node --test tests/custom-study.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `domain/custom-study.mjs` with the signatures above. In the file header, a one-line comment in Portuguese, following the other `domain` modules.
- [ ] **Step 4: Run.** Run: `cd app && node --test tests/*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** `app/src/domain/custom-study.mjs app/tests/custom-study.test.mjs` with the message "Estudo personalizado: escolha dos cards e condução da sessão".

### Task 3: Guardar a sessão e a janela de montar

**Files:**
- Create: `app/src/data/custom-study.ts`
- Create: `app/src/screens/CustomStudy.tsx`
- Modify: `app/src/styles.css` (new `.cs-*` block)

**Interfaces:**
- Consumes: everything from Task 2.
- Produces:
  - `loadSession(): Session|null` (through `parseSession`), `saveSession(s: Session): void`, `clearSession(): void`. Saving and clearing fire `dispatchEvent(new Event('titan-custom-study'))`.
  - `useCustomSession(): Session|null`. It listens to that event and to the browser's `storage` event, so another tab stays in sync.
  - `CustomStudyDialog(props: {scope: {deckId: string|null; title: string}; cards: Card[]; decks: Deck[]; reviews: ReviewLog[]; settings: Settings; fixedIds?: string[]; onClose: () => void})`:
    - it is mounted only while open and calls `showModal()` on mount;
    - closing (Esc, Cancelar or the backdrop) calls `onClose`;
    - with `fixedIds` (Biblioteca mode), it shows "N cards da Biblioteca" with a count field (200, 1–500) instead of the types;
    - "Começar":
      - if `loadSession()` exists and `sessionNext(...).remaining > 0`, it asks `confirm('Trocar a sessão atual (N restantes)?')`;
      - then it calls `saveSession(newSession(...))` with `id = crypto.randomUUID()` and `title` = the scope title (the Biblioteca uses "Biblioteca");
      - finally `location.hash = '#/revisar/personalizado'`.

- [ ] **Step 1: UI checklist.** Run `ui-consistency:finding-patterns` for the dialog, with `CardPanel` in `Library.tsx` as the reference for fields and labels (`prep-lab`, `.lib-select`, `.btn`), and save the checklist to the ledger. The project has no `<dialog>` yet: the design creates it as a new piece; record that in the ledger.
- [ ] **Step 2: Implement the store and the dialog.**
  - The kind choice uses `<fieldset>` with radio buttons labeled "Mais cards novos", "Mais revisões", "Esquecidos", "Adiantar" and "Por situação".
  - Every number field is a `<input type="number">` with min/max from `CUSTOM_KINDS` and a visible label:
    - "Quantos cards";
    - "Últimos dias", with hint "até 14";
    - "Próximos dias", followed by the ahead warning;
    - "Situação": a select with Novos / Vencidos / Todos, plus "Quantos cards".
  - The live count comes from `useMemo` over `customCandidates`. With "Todos", the shuffle happens only on "Começar", so the count does not jump.
  - Biblioteca mode has a single field, "Quantos cards", and a "Só treinar" checkbox; it uses the first `count` of `fixedIds`.
  - Styles use theme tokens only (`var(--surface)`, `var(--line)`, `var(--muted)`), a `::backdrop`, and a mobile breakpoint at ≤700px where the dialog takes the full width.
- [ ] **Step 3: Run.** Run: `cd app && npx.cmd tsc -b && node --test tests/*.test.mjs`. Expected: no type errors; all pass.
- [ ] **Step 4: Commit** the three files with the message "Estudo personalizado: janela de montar a sessão".

### Task 4: Revisão em modo sessão, entradas e rota

**Files:**
- Modify: `app/src/screens/Review.tsx`
- Modify: `app/src/screens/Decks.tsx`
- Modify: `app/src/screens/Library.tsx`
- Modify: `app/src/main.tsx`
- Modify: `app/src/styles.css`

**Interfaces:**
- Consumes:
  - `useCustomSession`, `saveSession` and `clearSession` (Task 3);
  - `sessionNext`, `markAnswered` and `trainAnswer` (Task 2);
  - `answerCard(..., custom)` (Task 1);
  - `CustomStudyDialog` (Task 3).
- Produces:
  - `Review` takes the extra prop `custom?: boolean`;
  - `Library` takes the extra props `reviews` and `settings`.

- [ ] **Step 1: Route.** In `main.tsx`, `param === 'personalizado'` renders `<Review … deckId={null} custom />`. `Library` receives `reviews` and `settings`.
- [ ] **Step 2: Review in session mode.** With `custom`:
  - **Queue:** the card comes from `sessionNext(session, cards, now)`, not from `deckQueue`.
  - **Header:** "← Baralhos · Estudo personalizado · <title> · N restantes". When `train` is on, it adds a "Só treinar" tag. An "Encerrar" button calls `confirm('Encerrar o estudo personalizado?')` and then `clearSession()`.
  - **Counted mode:**
    - the five buttons stay as they are;
    - `answer` calls `answerCard(card, key, options, Date.now(), true)`, then `saveSession(markAnswered(session, card.id))`.
  - **Train mode:**
    - two buttons, "Errei" (key 1) and "Acertei" (key 2), instead of the five;
    - each calls `saveSession(trainAnswer(session, card.id, right))`;
    - nothing calls Firestore.
  - **Waiting:** `card === null && remaining > 0` shows "Volta em N min" (rounded up from `waitUntil`) and the "Encerrar" button. The existing 30 s interval updates `now`.
  - **Done:** `remaining === 0` shows "Sessão concluída: N cards estudados" (`N = answered.length`) with "← Baralhos", and calls `clearSession()` once.
  - **No session:** `custom` without a session shows "Nenhum estudo personalizado em andamento." with "← Baralhos".
  - **Prefetch:** the audio prefetch uses the session's next 30 cards.
- [ ] **Step 3: Entry points.**
  - `Decks`:
    - in `deck-head`, a `btn quiet` button "Estudo personalizado" (icon `SlidersHorizontal`) with scope `{deckId: null, title: 'Todos os baralhos'}`;
    - in each row, an `icon` button with `aria-label="Estudo personalizado de <título>"`, scope `{deckId: deck.id, title}`;
    - above the table, while a session has `remaining > 0`, `<p className="notice">` "Estudo personalizado em andamento: N restantes" with a link `btn` "Continuar" to `#/revisar/personalizado`.
  - The "Nada para revisar agora" screen of the normal Review gets a `btn primary` "Estudo personalizado" button with the same scope as the screen.
  - In `Library`, `lib-top` gets a `btn quiet` "Estudar estes cards", disabled when the group is the trash or `list` is empty. It opens the dialog with `fixedIds = list.map(c => c.id)` and scope `{deckId: null, title: 'Biblioteca'}`.
- [ ] **Step 4: Run.** Run: `cd app && npx.cmd tsc -b && node --test tests/*.test.mjs && npx.cmd vite build`. Expected: no errors, all pass, build OK.
- [ ] **Step 5: Commit** the five files with the message "Estudo personalizado: sessão na Revisão e entradas nos Baralhos e na Biblioteca".

### Task 5: Publicar, verificar e registrar

**Files:**
- Modify: `docs/superpowers/HANDOFF.md`

- [ ] **Step 1: Publish** using the HANDOFF routine: a clean worktree copy, a `node_modules` junction, tests + tsc + build, then `npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164`. Push with `git push origin main` through `run_in_terminal`. Clean up the junction and the copy.
- [ ] **Step 2: Verify on the real site**, using "Só treinar" for everything that answers cards, so the user's schedule does not change:
  - **Decks:** the dialog opens from the general button and from one deck; the live count changes with each kind and field; "Começar" is disabled at 0.
  - **Train session:** "Errei" brings the card back three cards later; "Acertei" removes it; the session continues after a page reload; "Encerrar" clears it.
  - **Biblioteca:** a search plus "Estudar estes cards" builds the session with those cards; the button is disabled in the trash.
  - **Mobile 375×812:** the dialog fits the screen.
  - **Not verified:** answering a card in counted mode. That changes the real schedule; ask the user before doing it, or leave it unverified.
- [ ] **Step 3: HANDOFF.** Record the feature, what was verified and not verified, and the decisions from the design. Commit `docs/superpowers/HANDOFF.md` with the message "Handoff do estudo personalizado", then push.
