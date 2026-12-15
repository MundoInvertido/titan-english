# Titan English, etapa 2: base, cards e sincronização — Plano de implementação

> **Para quem executa:** use superpowers:subagent-driven-development ou superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas de seleção (`- [ ]`).

**Meta:** um site instalável onde você entra com o Google, importa os cards do Obsidian com as datas de revisão, revisa com as cinco respostas e vê o mesmo estado no PC e no celular, mesmo depois de revisar sem internet.

**Arquitetura:** app React + TypeScript + Vite em `Titan_english/app` (a pasta `spike` fica só como referência). Regras de negócio (agendamento, leitura das notas, conflito de revisão) ficam em módulos `.mjs` puros e testados com `node --test`. O Firestore com cache no aparelho guarda tudo em `users/{uid}/…`. Cada resposta grava, num único lote, o card atualizado e uma linha imutável em `reviews`.

**Tecnologias:** React 19, TypeScript, Vite, `vite-plugin-pwa`, `firebase` (Auth, Firestore, App Check), `ts-fsrs`, `@firebase/rules-unit-testing` com o emulador do Firestore.

**Desenho:** `docs/superpowers/specs/2026-12-14-titan-english-design.md` (seções 4.0, 4.4, 5, 6, 8, 11 e a decisão de voz de 15/12/2026).

## Restrições gerais

- Projeto Firebase `titan-english-85164`; a configuração pública já está em `spike/firebase-config.js` (copiar, sem Analytics).
- Plano gratuito (Spark). Nenhuma tarefa pode exigir faturamento.
- Visual: fundo `#FFFFFF`, tinta `#17201C`, secundário `#6B756F`, linha `#E6E9E7`, **único destaque** `#FAC775`; escuro: fundo `#141816`, destaque `#7A6420`. Fontes Literata (inglês) e Instrument Sans (interface). Uma coluna, no máximo 65 caracteres por linha, sem sombras nem degradês. Movimento só em resposta a toque, respeitando `prefers-reduced-motion`.
- Textos da interface em português do Brasil, frase com inicial maiúscula, verbos claros ("Criar cards", não "Enviar").
- Cinco respostas, nomes e agendamento do Titan Cards: `veryHard`, `hard`, `medium`, `easy`, `veryEasy` (bônus 1,3). Retenção 0,9; etapas de aprendizagem `1m 10m`; reaprendizagem `10m`; início do dia às 4 h, fuso America/Sao_Paulo.
- Um card **novo** por expressão por dia.
- Excluir é marca `deleted: true`; nunca apagar documento.
- Voz: a do navegador é a padrão; áudios importados do Obsidian ficam em `users/{uid}/audio/{cardId}` (MP3 em base64, abaixo de 1 MB por documento).
- Os arquivos do Obsidian só são lidos.
- Só o e-mail do dono entra; as regras do Firestore recusam qualquer outra conta.

## Pontos de atenção (cobertos por testes nas tarefas)

1. Importar duas vezes, ou reordenar as notas, não duplica nem perde card (Tarefa 3).
2. Nota com `?` sem áudio, áudio ausente na pasta, ou `<!--SR:` faltando: o card entra como novo ou é listado como "não reconhecido", e nada trava (Tarefa 3).
3. Dois aparelhos revisaram o mesmo card sem internet: vale a resposta mais recente pelo horário, e nenhuma linha de `reviews` se perde (Tarefa 5).
4. Relógio do aparelho atrasado em relação à última revisão: recusar a resposta com mensagem clara, sem corromper o card (Tarefa 2).
5. Sair da conta com gravações pendentes, ou abrir o site offline pela primeira vez, não perde dados nem mostra tela em branco (Tarefas 4 e 8).

---

## Mapa de arquivos

```
Titan_english/app/
  package.json, vite.config.ts, tsconfig.json, index.html, firebase.json, firestore.rules
  src/main.tsx                      entrada, rotas, tema
  src/styles.css                    fichas de cor e tipografia
  src/shell/Shell.tsx               navegação das três etapas + Biblioteca + Ajustes
  src/shell/SyncBadge.tsx           "Salvo neste aparelho" / "Sincronizado"
  src/firebase.ts                   app, Auth, Firestore com cache persistente, App Check
  src/auth/AuthGate.tsx             login Google, recusa outros e-mails
  src/domain/scheduler.mjs          agendamento (copiado e simplificado do Titan Study)
  src/domain/obsidian.mjs           leitor das notas e conversão de datas
  src/domain/reconcile.mjs          conflito de revisão entre aparelhos
  src/domain/queue.mjs              fila do dia e limite de um novo por expressão
  src/data/cards.ts                 leitura/gravação de cards, reviews, audio
  src/data/backup.ts                gera o arquivo de backup
  src/screens/Review.tsx            etapa Revisar
  src/screens/Import.tsx            importação com prévia
  src/screens/Settings.tsx          Ajustes
  tests/*.test.mjs                  testes de domínio
  tests/rules.test.mjs              testes das regras (emulador)
```

---

### Tarefa 1: Esqueleto do app, visual e navegação por etapas

**Arquivos:**
- Criar: `app/package.json`, `app/vite.config.ts`, `app/tsconfig.json`, `app/index.html`, `app/src/main.tsx`, `app/src/styles.css`, `app/src/shell/Shell.tsx`
- Copiar: `spike/firebase-config.js` → `app/src/firebase-config.ts` (mesmos dois exports)

**Interfaces:**
- Produz: componente `Shell({children}: {children: ReactNode})` com `<nav>` das etapas "Estudar", "Preparar", "Revisar" e links "Biblioteca" e "Ajustes". Rotas: `#/estudar`, `#/preparar`, `#/revisar`, `#/biblioteca`, `#/ajustes`, `#/importar`. Estudar e Preparar mostram "Chega na etapa 3" até lá; Biblioteca (buscar, editar, lixeira) mostra "Chega na etapa 3" e fica fora desta etapa.

- [ ] **Passo 1:** Criar o projeto Vite React TS em `app/`, com `vite-plugin-pwa` (manifest "Titan English", ícone simples em SVG, `display: standalone`) e `server.port = Number(process.env.PORT)||5173, strictPort`.
- [ ] **Passo 2:** Em `styles.css`, definir as variáveis de cor claro/escuro (`prefers-color-scheme`) e carregar Literata e Instrument Sans (auto-hospedadas via `@fontsource`, sem CDN). Coluna única `max-width: 65ch`.
- [ ] **Passo 3:** Implementar `Shell` com roteador por hash. Etapa atual com fundo `#FAC775`; no celular (< 640 px) as três etapas viram barra inferior. Foco visível por teclado.
- [ ] **Passo 4:** Verificar: `npm run build` termina sem erro; abrir no navegador, alternar as etapas e conferir claro, escuro e 375 px de largura. Esperado: a etapa atual destacada, sem rolagem horizontal.
- [ ] **Passo 5:** Registrar o ponto de parada no plano (marcar a tarefa como feita).

---

### Tarefa 2: Agendamento (revisão espaçada)

**Arquivos:**
- Criar: `app/src/domain/scheduler.mjs`, `app/tests/scheduler.test.mjs`
- Referência a copiar: `D:\Sites_titan\Titan_study\src\card-scheduler.mjs`

**Interfaces:**
- Produz (mesmas assinaturas do Titan Study, sem baralhos): `ANSWERS`, `DEFAULT_SRS`, `normalizeSrsOptions(raw)`, `studyDay(now, dayStartHour)`, `isDue(card, now)`, `scheduleAnswer(card, answer, options, now, reviewId) → {card, log, intervalMs}`, `reviewPreviews(card, options, now)`, `intervalLabel(ms)`.
- O `card` guarda o estado em `card.srs` (formato `ts-fsrs` com `algorithm: 'fsrs'`). Remover tudo que usa `deckLineage`, `decks`, `resolveSrsOptions` e `eligibleCards` (a fila nova está na Tarefa 6).

- [ ] **Passo 1: Testes que falham** em `scheduler.test.mjs`:
  - `muito fácil aplica o bônus 1,3 ao intervalo de um card em revisão` (card com `srs.state=2`, `scheduled_days=10`: após `veryEasy` o intervalo é maior que após `easy`).
  - `errar um card em revisão manda para reaprendizagem` (`veryHard` → `state=3`, `due` em 10 min).
  - `relógio anterior à última revisão é recusado` (lança erro com o texto "A data deste dispositivo é anterior à última revisão.").
  - `studyDay antes das 4 h conta como o dia anterior` (`studyDay` de 03:30 em São Paulo devolve a data de ontem).
  - `card sem srs é novo e está devido` (`isDue` verdadeiro).
- [ ] **Passo 2:** Rodar `node --test tests/scheduler.test.mjs`. Esperado: FALHA (módulo ausente).
- [ ] **Passo 3:** Copiar `card-scheduler.mjs` para `scheduler.mjs` e remover a parte de baralhos. Instalar `ts-fsrs` na mesma versão do Titan Study (`^5.4.2`).
- [ ] **Passo 4:** Rodar os testes. Esperado: 5 passam.
- [ ] **Passo 5:** Commit local da pasta `app` (ou, sem git, copiar a pasta para `Titan_english/backups/etapa2-t2`).

---

### Tarefa 3: Leitor das notas do Obsidian

**Arquivos:**
- Criar: `app/src/domain/obsidian.mjs`, `app/tests/obsidian.test.mjs`, `app/tests/fixtures/` (trechos reais abaixo)

**Interfaces:**
- Produz:
  - `parseNote(text: string, noteName: string) → {cards: ImportedCard[], skipped: {line: number, reason: string}[]}`
  - `ImportedCard = {key: string, front: string, back: string, expression: string|null, pronunciation: string, ipa: string, notes: string, audioRef: string|null, schedule: null | {due: string, intervalDays: number, ease: number}}`
  - `scheduleFromObsidian({due, intervalDays, ease}, now) → srs` (estado `ts-fsrs` completo, já validado por `validateSchedule`)
  - `cardKey(noteName: string, front: string, back: string) → Promise<string>` (SHA-256 em hexadecimal, 20 primeiros caracteres, do texto normalizado em minúsculas sem espaços repetidos; **não** inclui a posição)

**Formatos reais a reconhecer** (colocar nos fixtures, copiados das suas notas):
1. Bloco com `?` sozinho numa linha: frase em inglês acima, tradução abaixo, depois pronúncia ("🔡"), dicas ("🔹"), IPA ("🔤", em linha indentada, com ou sem crases) e, por fim, `<!--SR:!2026-02-08,37,290-->`. O áudio é uma linha `![[arquivo.mp3]]` logo antes da frase.
2. Bloco com `%?%` no meio de uma linha "Frase:" (expressão em `* **Tradução:**`, frase em inglês antes do `%?%`, tradução depois).
3. Blocos separados por `---`.

- [ ] **Passo 1: Testes que falham** em `obsidian.test.mjs`:
  - `lê o bloco com ? e extrai frase, tradução, pronúncia, IPA e áudio` (usar o bloco "The demands in the new project…": `front` contém "The **demands in** the new project are quite challenging.", `back` contém "As **demandas no** novo projeto…", `audioRef === 'The-demands-in-the-n-14021756d.mp3'`, `ipa === '/ðə dɪˈmændz ɪn ðə nuː ˈprɒdʒɛkt ɑr kwaɪt ˈʧælɪndʒɪŋ/'`).
  - `lê o agendamento` (`schedule` = `{due:'2026-02-08', intervalDays:37, ease:290}`).
  - `bloco sem SR entra como novo` (`schedule === null`).
  - `bloco sem áudio entra com audioRef nulo`.
  - `separador ? sem frase acima vai para skipped com motivo` (nenhuma exceção).
  - `a chave não muda ao reordenar os blocos` (mesmo `cardKey` com blocos em outra ordem) e `muda se a frase muda`.
  - `scheduleFromObsidian produz srs válido` (passa em `validateSchedule`; `due` igual à data do Obsidian às 04:00 de São Paulo; `scheduled_days = 37`; `stability = 37`; `difficulty` entre 1 e 10, **menor** para `ease 290` do que para `ease 200`; `state = 2`).
- [ ] **Passo 2:** Rodar `node --test tests/obsidian.test.mjs`. Esperado: FALHA.
- [ ] **Passo 3:** Implementar `parseNote` linha a linha: dividir por `---` e por `?`/`%?%`; uma linha que seja só `?` fecha o bloco anterior. Texto de pronúncia, dicas e IPA ficam em `pronunciation`, `notes`, `ipa`. Mapeamento de facilidade: `difficulty = clamp(10 - (ease - 130) / 220 * 9, 1, 10)`; `stability = intervalDays`. Registrar no arquivo, em um comentário, que os intervalos futuros podem diferir um pouco dos do Obsidian.
- [ ] **Passo 4:** Rodar os testes. Esperado: todos passam.
- [ ] **Passo 5:** Rodar o leitor contra as 12 notas reais (script `app/scripts/dry-run.mjs`, só lê) e anotar no plano: total de cards, quantos com agendamento (esperado ≈ 299 de ≈ 328), quantos em `skipped`. Se `skipped` passar de 10 %, parar e mostrar a você os motivos antes de seguir.

---

### Tarefa 4: Login, banco e regras de acesso

**Arquivos:**
- Criar: `app/src/firebase.ts`, `app/src/auth/AuthGate.tsx`, `app/firestore.rules`, `app/firebase.json`, `app/tests/rules.test.mjs`

**Interfaces:**
- Produz: `db` (Firestore com `persistentLocalCache({tabManager: persistentMultipleTabManager()})`), `auth`, `AuthGate({children})`, `uid()`. App Check com reCAPTCHA Enterprise e token de depuração em `localhost` (como no `spike/main.js`).
- Regra: leitura e escrita em `users/{uid}/**` só se `request.auth.uid == uid` **e** `request.auth.token.email == "<e-mail do dono>"` e `email_verified == true`. `reviews` aceita `create` e recusa `update`/`delete`. Tudo o mais é negado.

- [ ] **Passo 1:** Pedir a você o e-mail da conta Google do dono (para escrever na regra) e pedir que ative **Authentication → Google** no console do Firebase; passo a passo na hora.
- [ ] **Passo 2: Testes que falham** em `rules.test.mjs` (emulador): `dono lê e grava seus cards`; `outro uid não lê nem grava`; `e-mail diferente com o mesmo uid é recusado`; `não logado é recusado`; `reviews: create passa, update e delete falham`; `documento fora de users/{uid} é negado`.
- [ ] **Passo 3:** Rodar `npx firebase emulators:exec --only firestore "node --test tests/rules.test.mjs"`. Esperado: FALHA (sem regras).
- [ ] **Passo 4:** Escrever `firestore.rules` e `AuthGate` (botão "Entrar com Google"; conta com outro e-mail mostra "Esta conta não tem acesso" e botão "Sair"). Se houver gravações pendentes, "Sair" pede confirmação (`waitForPendingWrites` com aviso).
- [ ] **Passo 5:** Rodar os testes de regras. Esperado: todos passam.
- [ ] **Passo 6:** Publicar só as regras (`firebase deploy --only firestore:rules`) e entrar no site local com a sua conta. Esperado: entra; ao tentar com outra conta, é recusada.

---

### Tarefa 5: Cards, respostas e conflito entre aparelhos

**Arquivos:**
- Criar: `app/src/domain/reconcile.mjs`, `app/tests/reconcile.test.mjs`, `app/src/data/cards.ts`, `app/src/shell/SyncBadge.tsx`

**Interfaces:**
- Produz:
  - `reconcile(card, reviews) → card` — devolve o card com o `srs` da revisão **mais recente por `reviewedAt`** (empate: maior `id`); se o `card.srs.reviewId` já é o dessa revisão, devolve o mesmo objeto. `reviews` é a lista do card; usa `log.after` como agendamento.
  - `answerCard(card: Card, answer: AnswerKey, now = Date.now()) → Promise<void>` — roda `scheduleAnswer` e grava, em **um** `writeBatch`, `users/{uid}/cards/{id}` (campo `srs`) e `users/{uid}/reviews/{reviewId}` (`reviewId = <cardId>_<now>_<8 hex aleatórios>`).
  - `watchCards(cb)`, `watchReviewsFor(cardId, cb)`, `saveCard(card)` (edita só texto), `softDelete(cardId)`.
  - `SyncBadge`: "Salvo neste aparelho" enquanto houver gravações pendentes (`onSnapshotsInSync` + `metadata.hasPendingWrites`), "Sincronizado" depois.
- Campos do card: `id, expression, front, back, pronunciation, ipa, notes, source, audio: boolean, srs, deleted, createdAt, updatedAt`.

- [ ] **Passo 1: Testes que falham** em `reconcile.test.mjs`:
  - `vale a revisão mais recente por horário` (duas revisões de aparelhos diferentes; o card termina com o `after` da mais recente).
  - `não altera quando o card já reflete a revisão mais recente` (mesma referência).
  - `empate de horário desempata pelo id` (resultado igual nas duas ordens de entrada).
  - `revisão antiga chegando depois não desfaz a nova`.
  - `card sem revisões fica como está`.
- [ ] **Passo 2:** Rodar `node --test tests/reconcile.test.mjs`. Esperado: FALHA.
- [ ] **Passo 3:** Implementar `reconcile` como função pura.
- [ ] **Passo 4:** Rodar os testes. Esperado: todos passam.
- [ ] **Passo 5:** Implementar `cards.ts`: ao abrir o app, para cada card com revisão de `reviewedAt` posterior ao seu `srs`, chamar `reconcile` e gravar a correção (apenas o campo `srs`). Editar texto usa `updateDoc` só dos campos de texto, nunca de `srs`.
- [ ] **Passo 6:** Verificar no navegador com duas abas (modo offline em uma, pelas ferramentas do desenvolvedor): responder o mesmo card nas duas e voltar online. Esperado: duas linhas em `reviews`, e o card com o agendamento da resposta mais recente nas duas abas.

---

### Tarefa 6: Etapa Revisar

**Arquivos:**
- Criar: `app/src/domain/queue.mjs`, `app/tests/queue.test.mjs`, `app/src/screens/Review.tsx`

**Interfaces:**
- Consome: `isDue`, `scheduleAnswer`, `reviewPreviews`, `intervalLabel`, `studyDay` (Tarefa 2); `answerCard`, `watchCards` (Tarefa 5).
- Produz: `buildQueue(cards, reviewsToday, options, now) → Card[]`: cards devidos, ordem aprendendo → revisão → novos; respeita `newLimit` (20) e `reviewLimit` (200) do dia; **no máximo um card novo por `expression` por dia** (conta também os novos já respondidos hoje; card sem expressão não se agrupa); ignora `deleted`.
- Tela: frente com a frase em inglês (expressão em negrito) e botão de áudio; "Mostrar resposta"; verso com tradução, pronúncia, IPA, notas e origem; as cinco respostas com o intervalo previsto em cada botão; atalhos `1`–`5` e `Espaço`; modo **Só ouvir** (frente é só o áudio); contador "12 para hoje". Áudio: toca o MP3 de `audio/{cardId}` se existir, senão a voz do navegador (`speechSynthesis`, `en-US`). Estado vazio: "Nada para revisar agora" com a hora da próxima revisão.

- [ ] **Passo 1: Testes que falham** em `queue.test.mjs`: `limita 20 novos por dia contando os já respondidos`; `só um novo por expressão no dia`; `dois novos sem expressão entram os dois`; `learning vem antes de revisão e revisão antes de novos`; `card excluído nunca entra`; `card com due no futuro não entra`.
- [ ] **Passo 2:** Rodar. Esperado: FALHA.
- [ ] **Passo 3:** Implementar `buildQueue` e a tela. O texto em negrito vem de `**…**` convertido por uma função segura (sem `dangerouslySetInnerHTML`).
- [ ] **Passo 4:** Rodar os testes. Esperado: todos passam.
- [ ] **Passo 5:** Criar 3 cards de teste pela tela de Ajustes ("Adicionar card de teste", só em modo de desenvolvimento) e revisar: conferir os cinco botões, o áudio do navegador, o modo Só ouvir e o estado vazio. Verificar com captura de tela em 375 px e em 1280 px.

---

### Tarefa 7: Importar do Obsidian

**Arquivos:**
- Criar: `app/src/screens/Import.tsx`, `app/src/data/importer.ts`, `app/tests/importer.test.mjs`

**Interfaces:**
- Consome: `parseNote`, `cardKey`, `scheduleFromObsidian` (Tarefa 3); `db` (Tarefa 4).
- Produz: `planImport(files: {name: string, text: string}[], audioNames: Set<string>, existingKeys: Set<string>) → {toCreate: ImportedCard[], alreadyThere: number, missingAudio: string[], skipped: {note: string, line: number, reason: string}[]}` (pura, testada) e `runImport(plan, audioFiles: Map<string, File>, onProgress)` (grava em lotes de até 400 operações; o `id` do card é `cardKey`).
- Tela: dois botões "Escolher pasta das notas" e "Escolher pasta dos áudios" (`<input type="file" webkitdirectory>`); **prévia** com os números (a criar, já existentes, sem áudio, não reconhecidos, com datas de revisão) e a lista dos não reconhecidos; botão "Importar N cards" só depois da prévia; barra de progresso; ao fim, resumo. Notas de transcrição (sem `?`) não viram card; entram como texto só na etapa 3 (aqui são contadas como "para a etapa de textos").

- [ ] **Passo 1: Testes que falham** em `importer.test.mjs`: `segunda importação do mesmo material cria zero` (`existingKeys` com todas as chaves → `toCreate.length === 0`, `alreadyThere === N`); `áudio citado e ausente aparece em missingAudio mas o card ainda é criado`; `contagens batem com o material de teste (3 blocos: 2 com SR, 1 sem)`.
- [ ] **Passo 2:** Rodar. Esperado: FALHA.
- [ ] **Passo 3:** Implementar `planImport`. Em `runImport`, comprimir nada (os áudios do Obsidian já são MP3); recusar arquivo de áudio acima de 700 KB (vai para a lista de "áudio grande demais", card entra sem áudio).
- [ ] **Passo 4:** Rodar os testes. Esperado: todos passam.
- [ ] **Passo 5: Ensaio real, em duas rodadas.** (a) Importar uma só nota pequena e conferir no console do Firestore: card, `srs`, áudio. (b) Mostrar a prévia da pasta inteira para você conferir os números (≈ 328 cards, ≈ 299 com data, 332 áudios) **antes** de gravar; só importar tudo com o seu "pode importar". Depois importar de novo e ver zero criados.
- [ ] **Passo 6:** Conferir que os cards importados aparecem em Revisar com a data certa (um card com `due` no passado entra na fila; um com `due` futuro, não).

---

### Tarefa 8: Ajustes, backup e áudio offline

**Arquivos:**
- Criar: `app/src/data/backup.ts`, `app/tests/backup.test.mjs`, `app/src/screens/Settings.tsx`
- Modificar: `app/src/shell/Shell.tsx` (lembrete mensal)

**Interfaces:**
- Produz: `buildBackup(data: {cards, reviews, audio}) → Blob` (JSON, `format: 'titan-english-backup@1'`, áudio em base64); `restoreBackupPlan(json) → {cards, reviews, audio}` (valida o formato e lança erro claro se estiver errado).
- Ajustes: nome da conta e "Sair"; contagem de pendências; **Baixar backup**; **Restaurar backup** (com prévia dos números e confirmação); botão "Importar do Obsidian" (rota `#/importar`); limites diários (novos e revisões); tema (claro, escuro, sistema); contador "Voz do Gemini hoje: 0 de 10" (ainda sem uso; a geração de voz vem na etapa 3).
- Áudio offline: ao abrir, baixar para o cache do aparelho os áudios dos cards com `due` nos próximos 3 dias que ainda não estejam guardados. Lembrete: se passaram 30 dias desde o último backup, faixa discreta "Faça um backup" no topo.

- [ ] **Passo 1: Testes que falham** em `backup.test.mjs`: `ida e volta preserva cards, revisões e áudio`; `arquivo com formato desconhecido é recusado com mensagem`; `restaurar sobre dados existentes não duplica` (usa os mesmos ids).
- [ ] **Passo 2:** Rodar. Esperado: FALHA.
- [ ] **Passo 3:** Implementar `backup.ts` e `Settings.tsx`; guardar `lastBackupAt` em `settings` e o aviso mensal.
- [ ] **Passo 4:** Rodar os testes. Esperado: todos passam.
- [ ] **Passo 5:** Ensaio: baixar o backup, apagar um card (lixeira), restaurar e ver o card voltar. Abrir o site com o computador sem internet depois da primeira visita: esperado, abre e revisa os cards já baixados.

---

### Tarefa 9: Publicação e ensaio no PC e no celular

**Arquivos:**
- Modificar: `app/firebase.json` (Hosting com `public: dist`, regra de SPA e cabeçalhos de cache)

- [ ] **Passo 1:** `npm run build` e `node --test tests/*.test.mjs`; esperado: sem erro e todos os testes passam. Rodar também o teste das regras no emulador.
- [ ] **Passo 2:** Publicar com `firebase deploy --only hosting,firestore:rules` (só com o seu "pode publicar"). Conferir que `titan-english-85164.web.app` está nos domínios autorizados do login Google e da chave reCAPTCHA (já está na chave; conferir no Authentication).
- [ ] **Passo 3: Ensaio combinado com você:** (a) entrar no PC e no celular; instalar no celular como app; (b) no celular, ligar o modo avião e responder 3 cards; (c) no PC, responder outros 3; (d) desligar o modo avião e esperar o indicador mostrar "Sincronizado"; (e) conferir que os 6 aparecem nas revisões e que os agendamentos dos cards repetidos seguem a resposta mais recente.
- [ ] **Passo 4:** Conferir o painel de uso do Firestore no console: leituras e gravações do ensaio abaixo de 5 % do limite diário.
- [ ] **Passo 5:** Atualizar a tabela "Etapas" do desenho: marcar a etapa 2 como concluída, com a data e o que ficou de fora.

---

## Verificação final contra o desenho

- Pronta quando: **os 299 agendamentos entraram e uma revisão feita no celular sem internet apareceu no PC** (Tarefas 7 e 9).
- Fracassos a evitar, com a tarefa que os cobre: perder datas ou áudios (3, 7); um aparelho apagar o outro (5); cobrança surpresa (restrição geral e Tarefa 9, Passo 4).
