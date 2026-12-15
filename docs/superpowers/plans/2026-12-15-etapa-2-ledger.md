# Ledger — plan: docs/superpowers/plans/2026-12-15-etapa-2-base-cards-sincronizacao.md

Pre-flight: T2→T5/T6 (scheduleAnswer/isDue), T3→T7 (parseNote, cardKey, scheduleFromObsidian), T5→T6 (answerCard, watchCards). Sem conflitos de assinatura.

Ruling: pasta não é repositório git — sem commits; o registro é este ledger e os testes — custo se errado: sem histórico para desfazer; mitigação: backup da pasta antes de publicar.
Ruling: removido firebase-tools das dependências (instalação de 10+ min) — usar `npx -y firebase-tools` só no deploy — custo: deploy mais lento.
Ruling: Java instalado é a 1.8; o emulador do Firestore exige 21+ — testes de regras (tests/rules.rules.mjs) escritos mas não executados localmente; serão verificados contra o projeto real — custo: regra errada só aparece no ensaio real.
Ruling: arquivo de testes de regras chama-se rules.rules.mjs para não entrar em `node --test tests/*.test.mjs` — custo: nenhum.
Ruling: expressão do card = primeiro trecho em **negrito** da frase (agrupa cards da mesma expressão para a regra de 1 novo por dia) — custo: cards sem negrito não agrupam.
Ruling: reviews lidas em janela de 14 dias (fila do dia e correção de conflito) para economizar leituras — custo: conflito com mais de 14 dias de diferença não é corrigido.

Task 1: complete (build ok; tela de login conferida no painel, tema escuro)
Task 2: complete (scheduler.test.mjs 6/6)
Task 3: complete em código (obsidian.test.mjs 8/8); pendente: rodar nas 12 notas reais (dry-run) — ver Task 7
Task 4: código escrito (firebase.ts, AuthGate, rules); pendente: e-mail do dono, ativar login Google, publicar regras
Task 5: código escrito (cards.ts, reconcile 5/5); pendente verificação com duas abas logadas
Task 6: código escrito (queue 6/6, Review.tsx); pendente ensaio visual logado
Task 7: código escrito (importer-plan 5/5, Import.tsx); pendente dry-run real e importação
Task 8: código escrito (backup 4/4, Settings.tsx)
Suite: node --test tests/*.test.mjs → 34/34 pass; tsc --noEmit limpo; vite build ok

Dry-run nas 14 notas reais (node scripts/dry-run.mjs): 446 cards a criar, 297 com data (299 no texto; 2 repetidos idênticos), 0 não reconhecidos, 4 notas sem cards (textos). Áudios não estão na pasta das notas (ficam em outra pasta; 327 citados). 95 cards sem data vêm da subpasta "Desiring God" e 18 de "God Changes Hearts" (novos).
Suite após ajuste do "?" solto: 35/35.
Parado em: Tarefa 4, passo 6 — precisa de autorização para ativar o login Google no console e publicar as regras.

Task 4 (parcial): login Google ativado no console (nome público "Titan English", e-mail de suporte = conta do console). O banco Firestore ainda NÃO existe no projeto (a página de regras redireciona para a visão geral); criar o banco exige escolher a região, que não muda depois — aguardando decisão do usuário.

Task 4 (cont.): banco Firestore (default) criado em southamerica-east1 (São Paulo), edição Standard, modo de produção, sem backups agendados (exigem plano pago). Regras publicadas pelo console (somente a conta dona, email_verified; reviews imutáveis). Arquivo local app/firestore.rules tem o e-mail; app/firestore.rules.template é o modelo usado pelo teste.
Ruling: regras publicadas pelo editor do console (colagem) em vez do CLI, para não exigir `firebase login` — custo: o arquivo local e o publicado podem divergir; conferir no deploy final.
Bloqueio: o popup de login Google só abre com clique do usuário no painel (auth/popup-blocked quando eu clico). Aguardando o usuário entrar.

Ensaio logado (localhost:5174): login Google ok; banco lê e grava pelas regras publicadas; 3 cards de teste (ids teste_0..2, origem "teste") criados pelo botão de desenvolvimento; Revisar mostra frase com grifo, verso, cinco botões com intervalos 1 min / 6 min / 10 min / 8 d / 10 d; resposta "Fácil" gravada (card + revisão) sem erro e voltou a "Sincronizado".
Pendente: importação real (usuário escolhe as pastas: notas "Inglês" e áudios "08 - ARQUIVOS/Audios"), ensaio de duas abas/offline, deploy (T9). Os 3 cards teste_* devem ser apagados antes do uso real.

Task 7 (importação): feita pelo usuário no Chrome com o arquivo único titan-import.json (gerado por scripts/pack.mjs, só leitura): 446 cards, 297 com data, 308 com áudio, 19 áudios citados e não encontrados, 0 não reconhecidos, 12,3 MB. Importação concluída (mensagem do app); cards aparecem no console (ids em hash).
Ruling: importar por arquivo único (modo "import" no backup) em vez de escolher pastas no navegador — o seletor de pastas travava o computador com a pasta de áudios no Drive e não abre no painel do app — custo: etapa extra de rodar o script; cards já existentes são pulados, então reimportar é seguro.
Limpeza: cards teste_0, teste_1, teste_2 apagados pelo console (apenas os 3, com o caminho conferido em cada caixa de confirmação).
Pendente: conferir Revisar com a fila real, duas abas/offline, prefetch de áudio offline (ainda não implementado), deploy (T9, só com "pode publicar"). titan-import.json fica fora do deploy (está na pasta do projeto, não em app/).

Conferência do usuário no Chrome: Ajustes mostra 446 cards ativos, Sincronizado; Revisar mostra 219 para hoje; áudio do Obsidian toca bem.
Correção: pronúncia/notas mostravam ** e _ crus → Marked agora trata **negrito** e _itálico_ também nesses campos (tsc limpo).
Novo requisito do usuário: replicar identidade visual, menus e dashboard do Titan Study, mudando só as cores do tema. Prioridade segue sendo o backend; passada visual fica depois da etapa 2 (ou etapa 3). Ruling: não mexer no visual agora — pedido explícito de prioridade ao backend — custo: retrabalho de telas depois.

Task 8 (prefetch): Revisar baixa para o cache local os áudios dos próximos 30 cards com áudio da fila (prefetchAudio em data/cards.ts; ignora offline/erros; 1 leitura por áudio por sessão). Ruling: 30 cards da fila em vez de "próximos 3 dias" do plano — a fila já é o que será revisado, e limita leituras (cota grátis 50 mil/dia) — custo: quem passa de 30 cards offline cai na voz do navegador. tsc limpo, 36 testes ok.

Teste offline/duas abas: usuário optou por pular ("Pular teste"); fica como deferred — verificar no celular após publicar. Build de produção ok (dist com sw.js e manifest).

Task 9 (publicação): usuário disse "Sim, pode publicar". firebase login feito pelo usuário (recusou o Gemini no Firebase). Deploy `firebase deploy --only hosting,firestore:rules` ok: 42 arquivos, regras já estavam iguais (publicadas pelo console), Hosting https://titan-english-85164.web.app. Domínios autorizados do login Google já incluem titan-english-85164.web.app e .firebaseapp.com (padrão), sem alteração.
Obs: PowerShell bloqueia npx.ps1 (política de execução); usei npx.cmd. Pendente: ensaio PC + celular no endereço publicado (login, revisar, modo avião), uso do Firestore.

GitHub Pages (pedido do usuário, repositório público): git init em Titan_english (branch main), commit inicial local. Base do Vite via VITE_BASE (build com /titan-english/ conferido: manifest, ícone, assets e service worker corretos). Workflow .github/workflows/pages.yml (testes + build + deploy). .gitignore exclui titan-import.json, spike/, firestore.rules (tem o e-mail; o modelo .template fica), dist, node_modules.
Ruling: spike/ fora do repositório — descartável e com config própria — custo: histórico da etapa 1 só nos docs. Ruling: git user local genérico "Titan English" com e-mail noreply — não tenho a identidade do usuário — custo: autoria dos commits precisa ser ajustada se ele quiser.
Pendente (usuário): criar repositório público no GitHub, push, ativar Pages com fonte "GitHub Actions"; depois adicionar <usuario>.github.io em Domínios autorizados do login Google (peço OK) e conferir App Check/reCAPTCHA.

GitHub: repositório público MundoInvertido/titan-english, push da main feito. Pages com fonte "GitHub Actions" (usuário trocou; a primeira ativação foi "Deploy from a branch" e dava 404). Workflow reexecutado: verde. Site: https://mundoinvertido.github.io/titan-english/ (200, tela de login ok; erro de registro do service worker só no painel do app, sw.js e manifest servidos 200).
Console Firebase (autorizado pelo usuário): domínio mundoinvertido.github.io adicionado em Authentication > Domínios autorizados (tipo Custom).
Pendente: usuário testar login no endereço do Pages (possível erro de App Check: domínio na chave reCAPTCHA). Dois endereços = dois caches/logins; escolher um para o celular.

Ensaio no Pages: usuário confirmou "Funcionou" (login e Revisar em mundoinvertido.github.io/titan-english). Ensaio no Hosting também "Funcionou".
Final review: self-review (no subagents; usuário não pediu) — lido: answerCard (batch card+revisão), repairConflicts, watchRecentReviews, prefetch, importação por arquivo, regras. Sem finding crítico/importante.
Final: minor (deferred): janela de 14 dias de revisões — aparelho offline por mais de 14 dias pode não reconciliar revisões antigas.
Final: minor (deferred): teste offline/duas abas não executado pelo usuário (pulado); testes de regras só rodam com Java 21+ (máquina tem 1.8).
Final: minor (deferred): visual do Titan Study (menus/dashboard, cores novas) ainda não replicado; pedido do usuário para depois do backend.
Final: minor (deferred): dois endereços publicados (Hosting e Pages) com cache/login separados.
Final: minor (deferred): botão "Adicionar cards de teste" só existe em desenvolvimento (import.meta.env.DEV); build de produção não o contém (conferido).

Passada visual (pedido do usuário): referência nomeada = Titan Study (worktree Titan_study_redesign, só leitura). Copiado: barra lateral (marca, grupo de itens com ícones lucide, caixa "estudos na nuvem"), cabeçalho (menu, caminho "Meu espaço >", tema, avatar+e-mail, sair), título+subtítulo por página, painel inicial (cartão grande + cartão lateral + 4 indicadores), blocos sem borda, botões em pílula, fonte Outfit. Cor própria: verde-petróleo com botão coral (claro e escuro). Menu no celular vira gaveta (como no Titan Study), no lugar da barra inferior da spec.
Ruling: barra inferior da spec trocada por gaveta lateral, igual ao Titan Study — o usuário pediu a mesma identidade/menus — custo: um toque a mais para trocar de etapa no celular. Ruling: rota padrão passa de Revisar para Início (painel). Ruling: cores — verde-petróleo/coral escolhidas por mim para dar ênfase ao inglês; custo: trocar tokens em styles.css se não agradar.
Novo: src/domain/dashboard.mjs (+4 testes, 40 no total), src/screens/Home.tsx, Shell reescrito, styles.css reescrito, deps lucide-react e @fontsource/outfit (Literata/Instrument Sans removidas do main). Conferido no navegador por prévia temporária sem login (removida): claro, escuro, celular, gaveta. Não conferido com login real.
