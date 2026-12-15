# Etapa 1: teste das incertezas

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Execução nativa, nesta sessão.

**Goal:** descobrir se frases, voz e legenda por link funcionam no plano gratuito, e com quais cotas.

**Architecture:** uma página de teste descartável em `spike/`, sem login e sem banco. A configuração do Firebase é colada na própria página e fica no navegador. Só o leitor de legendas (`lib.mjs`) será reaproveitado.

**Tech Stack:** Vite, `firebase/ai` (Gemini Developer API), `@breezystack/lamejs`, player do YouTube.

**Spec:** `docs/superpowers/specs/2026-12-14-titan-english-design.md`

## Global Constraints

- Plano gratuito (Spark). Modelos: `gemini-3.8-flash` e `gemini-3.8-flash-tts`, editáveis na página.
- App Check obrigatório; em `localhost` usa token de depuração.
- Texto vindo da IA entra na página só como texto, nunca como HTML.
- Sem repetição automática de pedidos.

## Review Focus

- Configuração colada como código JavaScript (chaves sem aspas): deve ser aceita.
- Transcrição colada com tempo e texto em linhas separadas, ou `h:mm:ss`: deve virar frases com tempo.
- Resposta da IA fora do formato: mensagem de erro, sem quebrar a página.
- Cota esgotada (429): mensagem completa visível, sem novo pedido.
- Link que não é do YouTube: recusado antes de gastar cota.

## Tarefas

### Tarefa 1: leitor de legendas e utilitários

**Files:** Create `spike/lib.mjs`, `spike/lib.test.mjs`

**Produces:** `parseCaptions(text): {start:number,end:number|null,text:string}[]` (SRT, VTT e "Mostrar transcrição"); `parseConfig(text): object`; `youtubeId(url): string|null`.

- [ ] Testes que falham, depois o código, até `node --test lib.test.mjs` passar.

### Tarefa 2: página de teste

**Files:** Create `spike/package.json`, `spike/index.html`, `spike/main.js`

- [ ] Quatro blocos: conexão, frases (resposta em campos fixos, com tempo e tokens), voz (WAV, MP3 e voz do navegador, com tamanhos), legenda (player, Gemini pelo link com minuto inicial e final, ou texto colado).
- [ ] `npx vite build` sem erros.
- [ ] Conferir no navegador o que funciona sem Firebase: leitura de legenda colada, player e mensagens de erro.

### Tarefa 3: teste com o Firebase (depende de você)

- [ ] Criar o projeto `titan-english`, ativar o AI Logic com "Gemini Developer API", colar a configuração na página e registrar o token de depuração.
- [ ] Anotar as cotas do AI Studio, a qualidade da voz e a da legenda de um vídeo seu, e atualizar o plano geral.
