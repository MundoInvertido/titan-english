# Titan English — handoff (2026-12-17, atualizado após Gerar frases com áudio)

Documento para começar uma conversa nova sem perder o contexto. Leia inteiro antes de agir.

## 1. O que é
Site para estudar inglês por **texto** (e, no futuro, por **vídeo**), com o sistema de cards do Titan Study. Uso pessoal do dono do projeto. Plano gratuito (Spark) apenas. Idioma da conversa: português do Brasil.

Fluxo em 3 etapas: **1 Estudar** (ler e grifar) → **2 Preparar** (grifos viram cards) → **3 Revisar** (repetição espaçada).

O visual, os menus e o dashboard replicam o Titan Study; só as cores do tema mudam. Não redesenhar.

## 2. Onde está
- Pasta: `D:\Sites_titan\Titan_english` (app em `app/`, docs em `docs/superpowers/`).
- Site (Firebase Hosting): https://titan-english-85164.web.app — projeto `titan-english-85164`.
- GitHub Pages: https://mundoinvertido.github.io/titan-english/ — repositório https://github.com/MundoInvertido/titan-english.git, branch `main` (o workflow publica no push).
- Material de estudo do usuário: `G:\Meu Drive\Second brain\01 - ÁREAS\Desenvolvimento Pessoal\Inglês` (14 notas `.md`); áudios em `G:\Meu Drive\Second brain\08 - ARQUIVOS\Audios`.
- Último commit publicado: `867ab96` (tudo está publicado nos dois lugares). Arquivos não versionados de propósito: `app/firestore.rules` (tem o e-mail do dono), `titan-import.json`, `spike/`.

## 3. Pilha
React 19 + TypeScript + Vite 8 (PWA), Firebase 13.5 (Auth Google, Firestore com cache persistente, App Check, AI Logic via `firebase/ai`), `ts-fsrs`, `lucide-react`, fonte Outfit, rotas por hash (`#/estudar/<textId>`, `#/revisar/<deckId|todos>`).

Dados em `users/{uid}/`: `cards`, `reviews` (imutável), `audio`, `settings/main`, `settings/providers`, `decks`, `texts/{id}/parts/{n}`, `highlights`. As regras são genéricas (só o dono, `reviews` só cria e lê), então coleções novas não exigem deploy de regras.

## 4. Comandos (em `app/`)
```powershell
npm test            # node --test tests/*.test.mjs  (113 testes passando)
npx.cmd tsc --noEmit
npx.cmd vite build
npx.cmd -y firebase-tools deploy --only hosting --project titan-english-85164
```
- Use `npx.cmd` (o PowerShell bloqueia `npx.ps1`).
- Servidor de desenvolvimento: `preview_start` com o nome `titan-english-app` (porta 5173, definido em `D:\Sites_titan\.claude\launch.json`). Há também `titan-english-teste`.
- O Firebase às vezes falha com `ECONNRESET`; repetir resolve.
- **Push ao GitHub:** o terminal do agente não consegue autenticar. Rode `git push origin main` pela ferramenta `run_in_terminal` (aba do painel Terminal do usuário); o Git Credential Manager abre o login no navegador e o usuário confirma.
- Git Bash precisa de `MSYS_NO_PATHCONV=1` para variáveis de ambiente com barras.
- O app é PWA: depois de publicar, o usuário vê a versão nova só na segunda abertura (ou com `Ctrl+Shift+R`).

## 5. O que já existe (tudo publicado)
- **Backend e dados:** login Google, Firestore, sincronização, importação das notas do Obsidian, backup/restauração (decks, textos com partes, grifos; `settings` e chaves ficam de fora), conflitos de revisão reparados.
- **Revisar:** dashboard no Início, fila de revisão com FSRS, tabela de baralhos (`#/revisar`), mover card de baralho, apagar/renomear baralho.
- **Baralhos:** um por texto (kind `text`), mais os da importação e manuais. Subbaralhos ficaram para depois.
- **Estudar:** colar texto, lista de textos, leitor com posição salva. Ao selecionar um trecho: tradução rápida (Google gtx não oficial, MyMemory de reserva) com cadeado e botão Copiar. **Grifar** grava o grifo e pede à IA o sentido no contexto, 3 exemplos e pronúncia. Links para Google Tradutor e Context Reverso.
- **Provedores de IA** (Ajustes): Gemini pelo Firebase AI Logic (padrão, sem chave), OpenAI, Gemini com chave, OpenRouter, DeepSeek, Groq e endereço próprio compatível com OpenAI. As chaves ficam sincronizadas no Firestore (decisão do usuário, ciente do risco) e o usuário as digita; elas não entram no backup.
- **Preparar** (`app/src/screens/Prepare.tsx`): lista de grifos sem card, por texto. Cada frase (a do texto + 3 exemplos + as que o usuário adiciona ou a IA gera com **Gerar mais frases com IA**) tem, nesta ordem: Inglês, IPA da frase inteira, Pronúncia da frase inteira (só letras do português), Português com a expressão entre `**`. **Criar cards** grava no baralho do texto; **Descartar** tira da lista. O card: frente = inglês com a expressão em negrito colorido; verso = IPA, pronúncia e português (expressão destacada). Ids de card determinísticos (grifo + frase), sem duplicar.
- Lógica pura testada em `app/src/domain/*.mjs`; IA em `app/src/data/llm.ts` e `gemini.ts`; pedidos e leitura das respostas em `domain/gemini-format.mjs` (inclui `cleanPron`, que descarta pronúncia com símbolos fora do português).

- **Gerar frases com áudio** (spec `specs/2026-12-17-gerar-frases-audio-design.md`, plano e ledger em `plans/2026-12-17-gerar-frases-audio*`): botão único **Gerar frases** no Preparar; cards nascem com `audioPending`; fila automática (`data/audio-queue.ts`, lógica em `domain/voice.mjs`) tenta Gemini pelo Firebase (10/dia), Gemini com chave (10/dia), ElevenLabs e rota compatível com OpenAI, e cai na voz do navegador quando todas acabam; MP3 no navegador com `@breezystack/lamejs` (LGPL, bloco separado); Ajustes > Voz com ordem, chaves, Testar e contador; uso do dia em `settings/main.voiceUsage`. Publicado **sem teste ao vivo**, por escolha do usuário.

## 6. Não verificado (importante)
- **Áudio real dos cards:** nenhum áudio foi gerado pela fila no banco real; não se sabe ainda o tempo, o tamanho do MP3, nem se o Gemini devolve WAV ou PCM cru (o código trata os dois). Voz padrão do ElevenLabs e modelo `gpt-4o-mini-tts` não confirmados.
- A IA **real** devolvendo IPA, pronúncia e a marcação `**` no formato certo. Só foi vista com dados de exemplo; o usuário testou e disse que "deu certo", mas a qualidade da pronúncia foi criticada (letras estranhas), e o pedido foi endurecido em `867ab96` sem retestar.
- Gravação real de **Criar cards** e **Descartar** no Firestore, e o card novo na Revisão.
- Rename/delete/move de baralho no banco real; Testar/Salvar com chave real; MyMemory de reserva; Copiar; restauração da posição de leitura.
- Teste offline e em duas abas no celular (o usuário pulou).
- O nome do modelo `gemini-3.6-flash` (Firebase AI Logic) e os modelos sugeridos por provedor podem mudar; o campo é editável.

## 7. Próximos passos (ordem sugerida)
1. **Testar o áudio ao vivo:** criar cards no Preparar, esperar a fila (até 1 min por card), ouvir na Revisão, conferir o contador em Ajustes > Voz e o aviso nos baralhos.
2. **IA de texto com lista de reserva: feito** (spec `specs/2026-12-17-modelo-por-tarefa-design.md`, plano e ledger `plans/2026-12-17-ia-lista-reserva*`). Grifar e Gerar frases tentam `settings/providers.order` em ordem (`runChain` em `domain/providers.mjs`); a pronúncia ficou sem modelo próprio, por decisão do usuário. Não testado com chaves reais.
3. ~~Ler o texto em voz alta no leitor~~ **Feito em 17/12:** botão Ouvir no leitor, com voz do navegador e chave "Voz da OpenAI" (MP3 guardado no IndexedDB `titan-audio`, até cerca de 50 MB), destaque com `CSS.highlights` e toque na frase para pular. Spec `specs/2026-12-17-ouvir-leitor-design.md`. Ainda não foi testado com áudio real da OpenAI nem no celular.
4. **Vídeos** (legendas/transcrição como texto + baralho por vídeo) e **Biblioteca**; subbaralhos depois.
5. Atualizar a tabela de etapas em `docs/superpowers/specs/2026-12-14-titan-english-design.md` (ainda não reflete baralhos, leitor e Preparar).
6. Pendências antigas: escolher um endereço publicado para o celular; teste offline.

## 8. Como trabalhamos (regras do usuário)
- **Processo:** para funcionalidade nova, usar as skills `superpowers`: brainstorming → desenho curto em `docs/superpowers/specs/` → aprovação → plano em `docs/superpowers/plans/` → execução com testes primeiro (TDD), ledger com linhas `Ruling:`, sem subagentes a menos que o usuário peça. Cada tarefa termina com commit.
- **Publicar:** correções e ajustes do que o usuário pediu são **publicados direto, sem perguntar** (Firebase Hosting + push), e revertidos se ele pedir. Funcionalidades novas grandes passam por desenho e aprovação antes.
- **Segurança:** nunca digitar nem guardar chaves de API, senhas ou tokens no lugar do usuário; nunca registrar o valor de uma chave em console, erro ou mensagem; nunca repetir o token de depuração do App Check. Se algo pedir cartão ou cobrança, parar e avisar (o usuário quer ficar no plano gratuito). Criar conta, aceitar termos e mudar configurações exigem pedido explícito no chat.
- **Interface:** o app roda no Claude desktop; manter a lista de tarefas (`update_plan`) e fechar cada turno com `wrap_up` e uma mensagem final em português. Ao referenciar arquivos, usar links Markdown relativos.
- Pronomes: neutro (they/them) quando não forem informados; nunca deduzir pelo nome.
- Memória do projeto: `D:\Users\nathanael.lacerda_pr\.claude\projects\D--Sites-titan\memory\` (índice em `MEMORY.md`; inclui visual do Titan Study e a regra de publicar correções).

## 9. Armadilhas conhecidas
- **Cache do index.html:** até 17/12 o Firebase servia `/` com `max-age=3600`, e o usuário não via versões novas. Agora `/`, `/index.html`, `/registerSW.js` e `/manifest.webmanifest` vão com `no-cache` (`app/firebase.json`). O GitHub Pages ainda usa `max-age=600`.
- **Voz (achados de 17/12, no site real):** a cota de 10 vozes/dia do Gemini no projeto já estava esgotada; o ElevenLabs grátis responde 402 pela API (agora conta como cota e pula o provedor); o Gemini com a chave do usuário respondeu 200. Erros de provedor pulam o provedor, não o card.
- Gravações do Firestore só resolvem com confirmação do servidor; offline, `await` trava. Use `acked()` (em `data/texts.ts`). `createDeck` já trata isso.
- Restauração de textos grandes grava as partes em lotes de 5.
- Cada tela temporária de prévia sem login (`app/preview.html` + `app/src/preview.tsx`) deve ser apagada antes do commit.
- O botão **Gerar IPA, pronúncia e destaque** reescreve o português só das frases que o usuário não editou (`auto`).

## 10. Primeira mensagem sugerida para a conversa nova
> Leia `D:\Sites_titan\Titan_english\docs\superpowers\HANDOFF.md` e continue o desenvolvimento do Titan English. Comece conferindo o estado (`git log`, `npm test`) e me diga o que você entendeu antes de propor o próximo passo.
