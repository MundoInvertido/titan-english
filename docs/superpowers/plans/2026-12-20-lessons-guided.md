# Lição guiada (estudar e praticar) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** sequência guiada que intercala leitura e prática dentro da lição.
**Architecture:** `domain/lesson-guided.mjs` (puro) monta passos `read`/`examples`/`items`/`point` + os passos de prática de `lesson-session.mjs`; `LessonPractice` ganha `mode` e um `ReadStep`; `LessonPage` troca o botão.
**Tech Stack:** React 19, TS, node:test.
**Spec:** docs/superpowers/specs/2026-12-20-lessons-guided-design.md

## Global Constraints
- Interface em pt-BR; visual do Titan (classes existentes); nada copiado do Duolingo.
- Passos de leitura não contam em acertos/XP (`ok: null`).

## Review Focus
- Lição sem `##` na explicação: vira uma seção só.
- Lição sem nada para ler (leitura, referência): `buildGuided` devolve `[]` e a tela mostra só "Praticar".
- Aparelho sem voz/microfone: nenhum passo de escuta/fala.
- Mais questões que vagas: sobras descartadas, nunca repetidas.
- Seção sem título (texto antes do 1º `##`): rótulo "Introdução".

### Task 1: domínio
**Files:** Create `app/src/domain/lesson-guided.mjs`, `app/tests/lesson-guided.test.mjs`; Modify `app/src/domain/lesson-session.mjs` (exportar `rng`, `shuffle`).
**Produces:** `introSections(md) -> {title, md}[]`; `assignExercises(texts: string[], exercises, cap=2, rand) -> number[][]`; `buildGuided(lesson, seed, caps) -> Step[]` com passos `{skill:'read', type:'read', title, md}`, `{skill:'read', type:'items', items, phrasal}`, `{skill:'read', type:'point', point}`, `{skill:'read', type:'examples', examples}`; devolve `[]` sem prática ou sem leitura.
- [ ] Testes: seções e título; atribuição por palavras e sobras; ordem leitura→prática; sem voz/mic; vazio; determinismo por semente.
- [ ] Implementar; `node --test tests/lesson-guided.test.mjs` verde; commit.

### Task 2: tela
**Files:** Modify `LessonPractice.tsx` (prop `mode`, `ReadStep`, passos de leitura sempre "respondidos", contagem só de prática), `LessonPage.tsx` (botões "Começar a lição"/"Só praticar", página em `<details>` durante a sessão), `styles.css`.
- [ ] `npm test`, `tsc`, navegador (gramática, phrasal, 375px); commit; deploy; handoff; push.
