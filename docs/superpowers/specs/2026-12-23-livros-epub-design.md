# Livros (EPUB) no leitor do Titan — desenho curto (2026-12-23)

## Por quê
O usuário quer ler livros no Titan e retirar expressões direto deles, sem copiar e colar. Inspiração: Readest.
Aprovado em 23/12: o livro abre dentro do leitor atual do Titan.

## Objetivos
- Nova entrada **Livros** no menu: estante com capa, autor e % lido. **Adicionar livro** aceita `.epub`.
- **Leitura:** sumário, um capítulo por vez, títulos e itálicos/negritos preservados, tamanho da letra e volta ao
  ponto em que parou.
- **Expressões:** selecionar, ver a tradução e grifar, como nos textos. O parágrafo do livro vai como contexto.
- Ouvir, Preparar e Gerar lição funcionam nos livros como nos textos.
- **Cards:** um baralho por livro; origem "Livros" na Biblioteca; o card guarda o livro e o capítulo.
- **Armazenamento:** vão para o Firestore do usuário só o texto e uma capa pequena. O arquivo EPUB não sai do aparelho.
- O livro entra no backup e é restaurado com capítulos e formatação.

## Fora do escopo
Imagens internas, virar páginas, PDF e MOBI, busca dentro do livro, notas do leitor.

## Anti-objetivos
- Livro pela metade na estante quando a importação falha.
- Mudar o que já funciona em Textos, Vídeos e Music.
- Pôr no repositório livros ou trechos de livros do usuário (o repositório é público).

## Restrições
- Plano gratuito do Firebase; documento do Firestore tem limite de 1 MB e não aceita lista dentro de lista.
- Nenhum código do Readest (AGPL-3.0). O motor é o foliate-js (MIT), do autor original.
- Livro com DRM não abre: o app avisa com clareza e não tenta contornar.
- O conteúdo do EPUB nunca entra na página como HTML; só como texto.

## Abordagens consideradas
- **Escolhida pelo usuário: livro dentro do leitor do Titan.** O EPUB vira capítulos de texto. Tudo que já existe
  funciona e sincroniza. Perde a aparência original.
- Página fiel, como no Readest: mantém imagens e páginas, mas exige refazer grifo e voz e guardar o arquivo fora.
- Readest separado, enviando os grifos: dois apps, e a licença AGPL se o Readest for modificado.

## Decisões do construtor (minhas)
- Um livro é um texto com o campo `book`, como o vídeo é um texto com `video`. Não há coleção nova.
- Só os módulos `epub.js` e `epubcfi.js` do foliate-js entram, copiados numa versão fixa e com a licença.
- **Capítulos:** começam onde o sumário aponta para o início de um arquivo do livro, ou onde um item de primeiro nível
  aponta para o meio de um. Subitens no meio de um arquivo aparecem no sumário e levam ao parágrafo, sem virar capítulo.
  Livro sem sumário: um capítulo por arquivo, com o primeiro título como nome.
- Quebra de linha simples vira espaço (versos ficam corridos); quebra dupla separa parágrafos.
- Números de nota de rodapé saem do texto, para não grudar nas palavras.
- Itálico feito só por CSS se perde; os das marcas `i`, `em`, `b`, `strong` e `cite` ficam.
- Tamanho da letra só nos livros, lembrado no aparelho.
- Livro com mesmo título e autor: o app pergunta antes de adicionar de novo.
- Livro sem capa mostra o título no lugar dela.

## Ordem
O "Repetir e responder nos textos" está sendo feito agora, na mesma pasta e no mesmo leitor. Este trabalho começa
depois que ele estiver concluído e gravado.
