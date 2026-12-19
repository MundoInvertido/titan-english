# Biblioteca — desenho

Data: 2026-12-19. Aprovação pendente.

## Para que serve

Hoje um card só aparece quando a Revisão o traz. Não há como achar um card específico nem corrigir frente, tradução, IPA ou pronúncia. Também não há como criar um card sem grifar um texto, nem jogar um card fora. A Biblioteca resolve isso: todos os cards separados em grupos, com filtros. Nela dá para adicionar, alterar e excluir cards, no estilo do navegador de cards do Anki. Ela substitui a página "Em breve" do menu (rota `#/biblioteca`).

## Metas

- Ver todos os cards numa tabela, separados por grupos: baralho, situação, origem e outros.
- Buscar e ordenar.
- Alterar qualquer campo de um card sem sair da tela.
- Adicionar um card à mão: a IA preenche os campos por padrão, e todos eles podem ser editados antes de salvar.
- Mandar para a lixeira, restaurar e apagar de vez.
- Agir em vários cards de uma vez: mover de baralho e mandar para a lixeira.

## Fora do escopo (por enquanto)

- Refazer o áudio de vários cards de uma vez. Isso gastaria a cota diária da voz de uma vez só.
- Editar o agendamento: datas, "esquecer" ou suspender.
- Textos e vídeos na Biblioteca. Eles continuam em Textos e em Vídeos.
- Criar, renomear ou apagar baralhos. Isso continua em Revisar.

## Anti-metas (seria um fracasso, mesmo funcionando)

- Abrir a Biblioteca gastar leituras do Firestore além das que o app já faz.
- Editar um card apagar o agendamento ou o histórico dele.
- Mandar para a lixeira perder o histórico. A lixeira é o `deleted: true` que já existe.
- Apagar de vez sem confirmação, ou fora da lixeira.

## Caminhos considerados

1. **Escolhido — tudo no aparelho, com os cards que o app já carrega.** `watchCards` já mantém todos os cards em memória para a Revisão. A Biblioteca filtra, busca, ordena e conta em cima deles. É instantâneo e funciona offline, sem leituras novas. Custo: fica mais pesado com dezenas de milhares de cards, o que está longe da coleção atual (cerca de 500).
2. **Card novo como "grifo manual" que passa por Preparar.** Reaproveita mais código, mas tira o usuário da Biblioteca e divide a criação em duas etapas. Vai contra o estilo Anki escolhido.
3. **Paginar no servidor.** Exige índices, funciona mal offline e encarece as contagens. É complicação sem ganho no tamanho atual.

## Como fica a tela

No computador são três colunas:

```
[ Buscar em frente, tradução, IPA…            ] [+ Novo card]
┌ Grupos ──────────┐┌ Tabela ─────────────────────────┐┌ Card ───────────┐
│ Baralhos         ││ ☐ Frente  Tradução  Baralho  Próx││ Frente          │
│  Todos (497)     ││ ☐ Look to Jesus. …  Don't…  amanhã│ Tradução        │
│  ▸ subbaralhos   ││ ☐ I plead with you. Obsidian hoje ││ Expressão       │
│ Situação         ││ …                               ││ IPA · Pronúncia │
│  Novos · Hoje …  ││                                 ││ Dicas           │
│ Origem           ││ [Mover 3 selecionados] [Lixeira]││ Ouvir · Refazer │
│  Textos·Vídeos·…││                                 ││ áudio · Mover · │
│ Outros           ││                                 ││ Lixeira         │
│  Sem áudio·Lixeira│                                 │└─────────────────┘
└──────────────────┘└─────────────────────────────────┘
```

- **Grupos** (à esquerda, cada um com contagem; escolher um filtra a tabela):
  - Baralhos: "Todos", e cada baralho na árvore de `parentId`, com os de texto e vídeo. Escolher um baralho inclui os subbaralhos dele, como em `cardsOfDeck`.
  - Situação: Novos, Para hoje (vencidos), Em aprendizagem, Agendados. Segue `isDue` e o estado FSRS do card.
  - Origem: lida do campo `source` que já existe. São quatro: Textos (`source` começa com "Texto:"), Vídeos ("Vídeo:" ou o card tem `video`), Importados do Obsidian (`source` é o nome da nota) e Manual ("Manual").
  - Outros: Sem áudio (`audio` falso) e Lixeira (`deleted`).
  - Fora da Lixeira, os cards apagados nunca aparecem.
  - Busca e grupo se combinam: o grupo escolhido mais o texto buscado.
- **Busca:** procura em frente, tradução, expressão e IPA, sem diferenciar maiúsculas nem acentos.
- **Tabela:**
  - colunas: Frente, Tradução, Baralho e Próxima revisão ("novo", "hoje", "amanhã", "em 6 d");
  - clicar no título de uma coluna ordena por ela; a ordem inicial é a dos mais recentes primeiro;
  - os marcadores `**…**` da expressão aparecem destacados, como na Revisão;
  - para listas grandes, a tabela mostra os primeiros 100 e um botão "Mostrar mais".
- **Seleção:**
  - clicar numa linha abre o card no painel;
  - Ctrl ou Shift + clique, ou as caixinhas, marcam vários;
  - com vários marcados, aparecem "Mover para…" (lista de baralhos) e "Lixeira";
  - na Lixeira, os botões viram "Restaurar" e "Apagar de vez".
- **Painel do card:**
  - campos editáveis: frente, tradução, expressão, IPA, pronúncia e dicas;
  - o texto é salvo sozinho ao sair do campo, com `saveCardText`, sem tocar em `srs`;
  - botões: Ouvir (o mesmo player da Revisão), Refazer áudio, Mover de baralho e Lixeira;
  - Refazer áudio marca o card como sem áudio, para a fila de áudio gerar de novo com a voz escolhida em Ajustes.
- **Novo card:**
  - o painel abre vazio, com a frase em inglês, a expressão a aprender (marcada com `**…**` ou num campo próprio) e o baralho; o baralho começa no grupo escolhido, se for um baralho;
  - "Preencher com IA" usa a mesma tradução dos grifos (`translateHighlight`) e preenche tradução, IPA, pronúncia e dicas;
  - o usuário ajusta e clica em Salvar; também pode preencher tudo à mão, sem IA;
  - o card é gravado com `source: "Manual"`, sem agendamento (novo), e entra na fila de áudio;
  - se a IA falhar (cota ou rede), a mensagem diz o motivo e os campos continuam editáveis à mão.
- **Lixeira:**
  - mandar para a lixeira não pede confirmação e mostra "Desfazer" por alguns segundos;
  - "Apagar de vez" só existe dentro da Lixeira e pede confirmação dizendo quantos cards serão apagados e que não há volta;
  - apagar de vez remove o card e o áudio dele (`audio/<id>`); os registros de revisão ficam, porque são histórico.
- **Celular:**
  - os grupos viram um botão "Grupos ▾" no topo;
  - a tabela vira lista (frente em cima, tradução embaixo);
  - o painel do card abre por cima, em tela cheia, com "← Voltar".

## Partes do como que já estão decididas

- A lógica pura fica em `app/src/domain/library.mjs`, com testes em `app/tests/library.test.mjs`. Ela cobre: grupos e contagens, busca sem acento, ordenação, situação de cada card e rótulo da próxima revisão.
- A tela fica em `app/src/screens/Library.tsx`, no lugar de `<Soon />` em `main.tsx`.
- Gravações novas em `data/cards.ts`:
  - criar card manual;
  - mover vários e mandar vários para a lixeira, em lote com `writeBatch` e no máximo 200 por lote;
  - apagar de vez;
  - refazer áudio.
- O visual segue os componentes e as classes que o app já usa. Nada de biblioteca de tabela nova.

## Deixado para quem constrói

- Os nomes exatos das funções e a forma do estado da tela.
- O tempo do "Desfazer".
- Como `**…**` é marcado no campo de frente.
- Os detalhes de largura das colunas e o corte do texto longo.
