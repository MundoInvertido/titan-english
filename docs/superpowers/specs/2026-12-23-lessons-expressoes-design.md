# Lessons de expressões — desenho (2026-12-23)

Substitui o formato de `2026-12-20-lessons-design.md`, `-lessons-guided-` e a parte de caminho de `-lessons-game-`.

## Por quê
O usuário quer remodelar as Lessons: sair da gramática e estudar phrasal verbs e expressões idiomáticas tirados dos
textos e vídeos dele. Referência: mairovergara.com, com uma expressão por lição, resposta rápida em português,
sentidos numerados e frases traduzidas. Leitura nossa do motivo: entender a fundo o que aparece no que ele lê e
assiste, em vez de seguir um curso. Proposta aprovada em 23/12, com a escolha **só textos e vídeos** (sem catálogo pronto).

## Objetivos
- **Uma lição por expressão**, com: resposta rápida; frases do conteúdo do usuário, com ▶ no vídeo e o sentido usado;
  sentidos numerados, cada um com 3 a 5 frases (inglês, português, áudio e nota curta quando ajuda).
- **Gerar lição**, no leitor, lista só phrasal verbs e expressões. Cada item marcado vira uma lição.
- **Sem repetição:** expressão que já tem lição ganha a nova frase na lição existente.
- **Tela Lessons:** busca e quatro categorias: Phrasal verbs, Expressões, Como se diz e Qual a diferença.
  - *Como se diz* mostra as mesmas lições pelo português ("continuar" → go on). Não cria lições próprias.
  - *Qual a diferença* nasce dentro de uma lição, em "Comparar com …", com expressões parecidas sugeridas pela IA.
- **Praticar** com as frases e os sentidos da lição. XP, meta, ofensiva e "Praticada" continuam.
- **Criar cards** leva a expressão e as frases da lição ao Preparar.
- **Refazer lição**, porque a IA pode errar. As frases do usuário e o progresso ficam.
- **Saem:** níveis, gramática, leituras, verbos irregulares, referência e o catálogo de phrasal verbs.
- **Ficam guardados:** XP, cards, grifos e as lições antigas geradas dos textos, em "Lições antigas".

## Fora do escopo
Catálogo pronto; criar lição digitando uma expressão; converter as lições antigas; áudio gravado; comentários e PDF.

## Anti-objetivos
Copiar textos ou frases do site de referência; gastar IA sem o usuário pedir; perder dados ao refazer ou repetir.

## Restrições
- Plano gratuito do Firebase; dados em `users/{uid}/lessons`. As regras não mudam.
- IA pela lista de provedores de Ajustes. Offline, as lições já criadas abrem.
- Há outra frente em andamento em `Reader.tsx` e `llm.ts` (praticar no texto). Esta começa depois dela.

## Abordagens consideradas
- **Escolhida:** lições criadas pela IA a partir do conteúdo do usuário e guardadas no banco. Pessoal, sem exemplos
  errados; a tela começa vazia e cada lição custa um pedido.
- Manter os 870 phrasal verbs como lista para explorar: a tela já nasce cheia. O usuário recusou.
- Só trocar o conteúdo do pacote fixo: não nasce dos textos e vídeos.

## Decisões do construtor (minhas)
- Itens de Gerar lição começam **desmarcados**, com "Marcar todas": cada lição nova é um pedido à IA.
- Expressão repetida usa um pedido curto, só para saber qual sentido aparece na frase. Se falhar, a frase entra sem número.
- Músicas usam o mesmo leitor, então também geram lições, como hoje.
- A mesma expressão tem uma lição só, mesmo que a IA mude a categoria dela.
- A lição guiada passo a passo sai: a página da lição já é a leitura. Lições antigas mantêm "Praticar" e os pontos.
- Apagar uma lição e gerar de novo começa do zero.
- Verbo separado ("turn it off") vale quando a IA aponta o trecho exato da frase.
