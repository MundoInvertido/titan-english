# Lessons — desenho

Data: 20/12/2026. Situação: aprovado pelo usuário em 20/12/2026 (caminho A, "Gerar lição" em Textos e Vídeos, VOA "na próxima versão").
Pesquisa de origem: conversa de 19–20/12 (pesquisa própria + pesquisa do ChatGPT de 20/12 em `Downloads/ChatGPT_pesquisereposítórios_20261220-0740.md`), com os repositórios baixados e abertos em 20/12.

## Intenção
Ensinar o que é essencial no inglês (gramática, phrasal verbs, verbos irregulares, expressões) — a estrutura por trás das expressões soltas que o app já coleta. Duas origens no mesmo módulo, decisão do usuário ("trilha e lições juntas"):
1. **Trilha:** um banco de lições pronto, por nível, montado com material aberto.
2. **Lições do meu conteúdo:** um botão **Gerar lição** em Textos e Vídeos, que tira do texto ou da legenda os pontos de gramática, phrasal verbs e expressões que aparecem nele, com a frase original (e o segundo do vídeo).

O que se aprende numa lição segue o caminho de sempre: grifo → Preparar → cards → Revisar. Uso pessoal, plano gratuito.

"Inglês com séries" entra pelo segundo caminho: uma cena de canal do YouTube (por exemplo, Learn English with TV Series) é adicionada em Vídeos, como hoje, e vira lição com **Gerar lição**.

## Objetivos
- Nova entrada **Lessons** no menu Etapas, depois de Music (`#/licoes`, `#/licoes/<id>`).
- **Lista de Lessons** com duas seções: **Trilha** (níveis A1–C2, mais as trilhas Phrasal verbs, Verbos irregulares e Referência) e **Das minhas leituras e vídeos** (lições geradas). Cada lição mostra nível, tipo e situação (Nova, Vista, Praticada).
- **Página da lição:** explicação, exemplos reais, exercícios, Grifar, Ouvir e créditos da fonte.
- **Explicar em português:** a IA dos provedores de Ajustes resume a explicação (o livro está em inglês) e o resultado fica salvo na lição.
- **Gerar lição** no leitor (vale para Textos, Vídeos e a aba Estudar do Music, que usam o mesmo leitor).

## Fora desta versão
- Lições da VOA Let's Learn English: conferidas em 20/12 (ver "VOA" abaixo); candidatas à próxima versão, como trilha própria.
- Áudios do Tatoeba (licença própria por áudio); o Ouvir usa a voz do navegador.
- Teste de nivelamento, situação "Dominada", dificuldade adaptativa, XP/pontos.
- Editar o texto das lições da trilha (só as lições geradas podem ser renomeadas ou apagadas).
- Vocabulário por tema (Openjam) e histórias (Global Storybooks).

## Anti-objetivos
- Guardar ou hospedar trechos de filmes e séries: vídeo só pelo player oficial do YouTube, como já é.
- Copiar explicações de canais ou sites com direitos reservados para o banco.
- Um segundo sistema de cards: tudo passa por Preparar.
- Gastar IA para abrir uma lição da trilha (o texto é pronto; IA só no "Explicar em português" e no Gerar lição).
- Pedir cartão ou sair do plano gratuito.

## Fontes e fatos conferidos (20/12)
| Fonte | Conteúdo real | Licença | Uso |
|---|---|---|---|
| [sazardev/english-from-zero-to-fluent](https://github.com/sazardev/english-from-zero-to-fluent) | Livro em `book/*.mdx` (~49 mil linhas, frontmatter `id/title/tags`): ~40 capítulos de gramática (partes 1–6), leitura/escrita (7–8), referência (10), exercícios e respostas (11), plano de 12 semanas (12), resumos por tema e nível (9-*), 415 verbos irregulares | MIT; verbos do Wiktionary (CC BY-SA), significados do WordNet | Texto das lições e verbos irregulares |
| [AbateG/english-trainer](https://github.com/AbateG/english-trainer) | `js/data.js`: 6 níveis, 36 temas (`id`, `title_en`, `desc_en`), 157 exercícios: 98 `mcq` (`options`, `answer`), 55 `fill`, 4 `listen`; campo `speak`. Enunciados em espanhol e inglês (o `prompt_en` às vezes cita frase em espanhol) | MIT | Ordem da trilha e exercícios |
| [sumanstats/phrases](https://github.com/sumanstats/phrases) (English Club, 14/04/2018) | `data/phrases.rda`: 1108 phrasal verbs, colunas PHRASES e MEANING | Pacote GPL-3; texto do English Club | Trilha Phrasal verbs |
| Tatoeba (arquivos de download, não o código `tatoeba2`) | Frases em inglês com tradução em português | CC BY 2.0 FR (exige crédito) | Exemplos das lições |

Descartados após abrir: **english.now** (o `curriculum.json` não está no repositório; cada instalação gera com IA; só há B1 em código), **English-Mastery** (descrições em indonésio), **Openjam** (vocabulário, traduções em persa), **Global Storybooks** (histórias infantis), **English-Practice** (site e repositório apagados).

**VOA Let's Learn English (conferido em 20/12):**
- Licença ([política de uso](https://learningenglish.voanews.com/p/6861.html)): textos, MP3, fotos e vídeos do Learning English são de domínio público e podem ser reutilizados, inclusive comercialmente, com crédito a learningenglish.voanews.com. Material de agências (AP, Reuters, AFP) fica de fora. Planos de aula e testes não são citados nominalmente.
- Nível 1: 52 lições ([índice](https://learningenglish.voanews.com/p/5644.html)); Nível 2: 30 lições e 5 revisões ([índice](https://learningenglish.voanews.com/p/6765.html)). Endereço de cada lição: `/a/<slug>/<id>.html`.
- Cada lição tem: vídeo principal, vídeo de Speaking Practice, vídeo de Pronunciation, Conversation (MP3 com o roteiro completo no HTML, no Nível 2), lista de palavras sem definição, Listening Quiz e um PDF de ~1,3 MB.
- O PDF da Lição 1 (convertido com `pdftotext`, 227 linhas) traz: tema, objetivos (Grammar: verb BE em apresentações; Speaking; Pronunciation: sons ligados; Learning Strategy), roteiro do vídeo de pronúncia, atividade de escrita e o quiz com perguntas. Dá para extrair por script.
- **Os vídeos são MP4 no servidor da VOA (`voa-video-ns.akamaized.net`), não YouTube.** Nenhuma lição aberta tinha vídeo do YouTube. O leitor de vídeos do app depende do player e das legendas do YouTube, então a VOA exige um player de vídeo comum (`<video>`) e tempos de frase próprios.

Outros fatos:
- O service worker só guarda `**/*.{js,css,html,svg,woff2}` (`app/vite.config.ts`): arquivos `.json` em `public/` não entram no pré-cache e não pesam a instalação.
- O leitor (`screens/Reader.tsx`) é o mesmo para texto, vídeo e música; o vídeo tem `times` por frase.
- IA de texto: `askWith`/provedores em `data/llm.ts`, pedidos e leitura em `domain/gemini-format.mjs`.
- Grifos (`Highlight`) pertencem a um texto (`textId`) e o Preparar agrupa por texto (`screens/Prepare.tsx`).
- Regras do Firestore são genéricas: coleção nova não exige deploy de regras.

## Formas consideradas
- **A. Pacote de lições dentro do app, convertido uma vez (escolhida pelo usuário).** Um script converte as fontes para JSON no repositório; o app baixa cada lição ao abrir. Conteúdo bom desde o primeiro dia, sem IA e sem mexer nas regras. Contra: corrigir o texto exige publicar.
- B. Importar tudo para o Firestore do usuário: editável, mas alguns MB gravados, passo de importação e cópia por usuário.
- C. Fontes só como referência para a IA gerar as lições: jogaria fora o texto humano do livro.

## Como funciona

### 1. O pacote (`app/public/lessons/`)
- `scripts/build-lessons.mjs` (roda à mão, não no build) lê as fontes de uma pasta local fora do repositório e grava:
  - `index.json`: trilhas → grupos → lições `{id, title, level, kind, track, source}`;
  - um `<id>.json` por lição;
  - `credits.json`: fontes, licenças e avisos MIT.
- Os dados convertidos ficam no repositório; as fontes brutas não. O `.rda` é convertido uma vez (Python `rdata` ou R) para `phrasal-verbs.source.json`, que fica junto do script.
- **Trilha por nível:** os 36 temas do English Trainer, na ordem dele (A1→C2). Cada tema recebe um ou mais capítulos do livro por uma tabela de correspondência escrita no script (ex.: "Present perfect" → `02-04-the-perfect`; "Phrasal verbs & collocations" → `03-03-phrasal-verbs` e `06-01-collocation`). Os 4 temas "Reading:" do trainer ficam como lições de leitura com seus exercícios.
- **Referência:** capítulos do livro sem tema correspondente, agrupados pela parte do livro (Gramática, Palavras, Frases, Leitura, Escrita). Os capítulos de exercícios/respostas (11-*) entram como exercícios das lições correspondentes quando o script conseguir associar; senão ficam de fora.
- **Phrasal verbs:** os 1108 agrupados pelo verbo principal (get, put, take, come, go, look…), em lições de até 12; verbos com poucos itens juntam-se em "Outros verbos A–Z".
- **Verbos irregulares:** os 415 em lições de 15, na ordem do livro.
- **Exemplos:** para cada lição, até 6 pares inglês–português do Tatoeba que contenham o item (o phrasal verb em qualquer forma: give/gives/gave/given/giving up; nas de gramática, palavras-chave definidas na tabela de correspondência). Cada par guarda o número da frase para o crédito. Frases com mais de 15 palavras ficam de fora.
- Nas lições de leitura, o `passage_en` do trainer vira o `passage` do exercício (o `passage_es` é descartado).
- **Exercícios das lições de phrasal verbs e verbos irregulares** (o trainer não tem): gerados pelo script, sem IA. Phrasal: múltipla escolha "qual o significado de X?" com 3 significados errados da mesma lição, e lacuna numa frase do Tatoeba com a partícula escondida. Irregulares: lacuna com o passado ou o particípio.
- Enunciados do trainer que citam frase em espanhol recebem a versão em português na tabela do script (são poucas; preenchidas à mão durante a execução).

### 2. Formato de uma lição
```
{ id, title, level, kind: 'grammar'|'phrasal'|'irregular'|'reading'|'mine',
  intro?: markdown,            // texto do livro (inglês)
  items?: [{en, meaning, forms?}],      // phrasal verbs / verbos
  examples: [{en, pt, ref}],   // ref = 'tatoeba:<n>' ou 'text:<id>:<part>:<para>'
  exercises: [{type:'mcq'|'fill'|'listen', prompt, passage?, options?, answer, speak?}],
  sources: [{name, url, license}] }
```
As lições geradas usam o mesmo formato, com `points` (ver 5) no lugar de `intro`.

### 3. Lista de Lessons (`#/licoes`)
- Topo: "Continuar" (última lição aberta) e contagem Vistas/Praticadas.
- **Trilha:** abas ou filtro por trilha (Níveis, Phrasal verbs, Verbos irregulares, Referência); níveis em blocos A1…C2 com as lições em lista e a situação de cada uma.
- **Das minhas leituras e vídeos:** lições geradas, da mais nova à mais antiga, com o título do texto/vídeo de origem.
- Rodapé: "Fontes e licenças" (abre `credits.json`).

### 4. Página da lição (`#/licoes/<id>`)
- Cabeçalho: título, nível, tipo, situação.
- **Explicação:** o markdown do livro (títulos, tabelas, citações, negrito/itálico, listas) e o botão **Explicar em português** (IA; resposta salva).
- **Itens** (phrasal/irregulares): tabela com o item, o significado e as formas; cada linha com Ouvir e **Ver em vídeos** (YouGlish, o painel que já existe).
- **Exemplos:** inglês e português, Ouvir (voz do navegador) e **Grifar** (selecionar um trecho, como no leitor).
- **Praticar:** os exercícios, um por vez (múltipla escolha com teclas 1–4, lacuna digitada, ouvir e escrever); no fim, acertos de N. Com 80% ou mais a lição vira **Praticada**; abrir a lição a marca como **Vista**.
- Rodapé: créditos da fonte (livro/trainer: MIT; Tatoeba: "Frases do Tatoeba, CC BY 2.0 FR", com link de cada frase).

### 5. Gerar lição (no leitor)
- Botão **Gerar lição** no cabeçalho do leitor.
- Usa a parte aberta do texto/vídeo (até 150 linhas, como a pontuação de legenda; partes maiores vão em pedaços, 3 ao mesmo tempo).
- A IA recebe o texto e a lista de ids/títulos da trilha e devolve pontos: `{kind: grammar|phrasal|expression|pronunciation, title, sentence, target, explanation (pt), pattern?, trailId?}`.
- Conferência pura (testada): a `sentence` tem de existir no texto (comparação sem diferença de maiúsculas e espaços) e o `target` dentro dela; `trailId` só vale se existir no índice. Ponto que falha é descartado.
- Tela "Encontrei N pontos": lista com caixinhas, tudo marcado; **Salvar lição** grava em `users/{uid}/lessons/{id}` com origem `{textId, part, title}`.
- Na lição gerada, cada ponto mostra a explicação, a frase original com o alvo destacado, **Ouvir no vídeo** quando há tempo (mesma lógica dos cards de vídeo), link para a lição da trilha relacionada, e **Grifar**, que grava o grifo **no próprio texto de origem** (mesmo `textId`, parte e parágrafo), seguindo o Preparar de sempre.
- Exercício automático, sem IA: uma lacuna por ponto (a frase com o alvo escondido).
- Sem provedor de IA respondendo: mensagem de erro com o motivo; nada é gravado.
- Um texto pode ter mais de uma lição gerada; o leitor mostra "Ver lição" quando já existe alguma.

### 6. Dados (Firestore)
- `users/{uid}/lessons/{id}`:
  - lição da trilha: só o estado `{status: 'seen'|'practiced', score, ptExplanation?, openedAt, updatedAt}` (o conteúdo vem do pacote);
  - lição gerada: o conteúdo inteiro (formato da seção 2) + estado + `origin`.
- Grifos vindos de lição da trilha: o `Highlight` ganha `lessonTitle` e `textId: 'lesson:<id da lição>'` (part 0, para = índice do exemplo); o Preparar mostra esses grifos agrupados por lição ("Lessons · <título>") e cria os cards num baralho **Lessons** (criado na primeira vez, kind `lessons`). O Preparar hoje usa `text.deckId` e `text.title`; para esses grifos, um "texto virtual" com o baralho Lessons e o título da lição cumpre o papel, sem gravar texto no Firestore. A frase do exemplo é o `context` do grifo. Grifos de lição gerada usam o texto de origem, sem mudança.
- Backup: a coleção `lessons` (geradas e estado da trilha) entra no backup e na restauração (`data/backup-format.mjs`).

## O que fica para quem constrói
- A tabela de correspondência tema ↔ capítulo e as palavras-chave de exemplo (escrever lendo o livro).
- Como apresentar a trilha no visual do Titan Study (seguir os padrões das telas existentes; rodar o levantamento de padrões de interface antes da primeira tarefa de tela).
- O renderizador de markdown (pequeno, próprio, ou uma biblioteca leve sem HTML bruto).
- O texto exato do pedido à IA e os limites de tamanho.
- Recorte do Tatoeba: baixar os arquivos por idioma (inglês, português e ligações) e filtrar no script.

## Decisões tomadas por mim (para o usuário conferir)
- Nome no menu **Lessons**, rota `#/licoes`, depois de Music.
- Trilha na ordem do English Trainer; explicações do livro em inglês, com "Explicar em português" sob demanda.
- Situações só Nova/Vista/Praticada (80%); "Dominada" fica para depois.
- Grifos da trilha num baralho único "Lessons"; grifos de lição gerada no baralho do texto de origem.
- Gerar lição trabalha na parte aberta do texto, não no texto inteiro.
- Cenas de séries entram por Vídeos + Gerar lição, sem tela própria.
