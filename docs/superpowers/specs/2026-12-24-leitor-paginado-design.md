# Leitor de livros em páginas — desenho curto (2026-12-24)

## Por quê
Ler um livro no Titan deve parecer abrir um leitor de EPUB (Readest, Moon+ Reader), e não uma página do site: ler por
mais tempo com conforto, sem perder grifos e cards. Aprovado em 24/12. Substitui o "virar páginas fora do escopo" de 23/12.

## Objetivos
- **Tela cheia:** sem menu nem cabeçalho do site. Tocar no centro mostra ou esconde os controles.
- **Virar página:** toque nas laterais, deslizar, setas/Espaço/PageUp/PageDown e roda do mouse. O capítulo seguinte entra
  sozinho. Uma página no celular, duas em tela larga. Opção de rolagem.
- **Aa:** tamanho, letra, entrelinha, margens, alinhamento, páginas ou rolagem, papel (automático, claro, sépia, escuro,
  preto). Lembrado no aparelho.
- **Painel lateral:** Sumário, Grifos e Busca. Um toque leva ao trecho.
- **Progresso:** barra arrastável, capítulo, porcentagem e páginas que faltam no capítulo.
- **Seleção:** menu junto ao trecho com a tradução, Grifar, Ouvir daqui, Praticar e Ouvir em vídeos. Tocar num grifo abre
  o significado ali mesmo.
- Continuam: posição salva, voz (vira a página sozinha), Repetir e responder, Gerar lição.

## Decidido pelo usuário
O toque na página vira a página; praticar uma frase passa para o menu da seleção.

## Fora do escopo
Imagens e diagramação original do EPUB, PDF/MOBI, notas do leitor, mudar Textos, Vídeos e Music.

## Restrições
Livros já importados funcionam sem reimportar. Nenhum código do Readest (AGPL). O conteúdo entra só como texto.

## Abordagens
- **Escolhida: tela própria para livros sobre o texto e os grifos já gravados**, com colunas de CSS.
- Só mudar o visual do leitor atual: não dá páginas.
- Mostrar o EPUB original: traz imagens, mas exige guardar o arquivo fora do aparelho e refazer grifos e voz.

## Decisões do construtor
- `readPos` ganha `offset` opcional: em tela pequena um parágrafo passa de uma página.
- O livro abre com os controles à vista; eles somem na primeira virada.
- Sem mexer na página: um rodapé discreto com o que falta no capítulo e a porcentagem.
- Clique do mouse sobre o texto espera 220 ms, para o duplo clique selecionar a palavra sem virar a página.
