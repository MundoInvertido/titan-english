# Importar destaques do Readest — desenho curto (2026-12-23)

Situação: aprovado em 23/12/2026.

## Por quê
O usuário lê no Readest e quer transformar os destaques em cards, sem redigitar. Ao avançar na leitura, importa de
novo e só os destaques novos entram. O usuário não tem o EPUB do livro, então a frase do livro não está disponível.

## Objetivos
- **Importar do Readest** no Preparar aceita os arquivos `.json` e `.md` exportados pelo Readest.
- Conferência antes de gravar: quantos são novos, quantos já entraram, e a lista dos novos para marcar.
- Importação cumulativa: nada que já entrou é alterado, duplicado ou trazido de volta.
- Um grupo por livro no Preparar e um baralho por livro, criado no primeiro card.
- As notas do usuário viram a tradução inicial, que ele pode editar.

## Fora do escopo
Ler o EPUB, ligar o destaque à área Livros, sincronizar direto com o Readest, exportar de volta, outros leitores.

## Anti-objetivos
- Sobrescrever um destaque já preparado, editado ou descartado no Titan.
- Fazer um pedido de IA por destaque logo ao importar (gasta a cota gratuita).
- Apresentar uma frase criada pela IA como se fosse do livro.
- Pôr trechos do livro ou os arquivos do usuário no repositório, que é público.

## Regras
**Identidade.** Cada destaque tem um código no Readest, presente no `.json` (`id`) e no link do `.md`
(`/book/<hash>/annotation/<id>`). O grifo no Titan usa um id fixo feito do livro e desse código. Se ele já existe em
qualquer estado (pendente, preparado, descartado ou apagado), é pulado. Alternar entre `.json` e `.md` não duplica.

**O que muda depois.** Nota alterada no Readest não altera o Titan. Destaque apagado no Readest continua no Titan.

**Seleção.** Com cores (`.json`), violeta vem marcado e as demais cores, desmarcadas. No `.md`, sem cores, vêm marcados
os trechos de até 6 palavras. O que ficar desmarcado não é gravado e aparece de novo na próxima importação.

**Limpeza.** Marcadores de página ficam de fora: no `.json` pelo tipo; no `.md`, os vazios e os terminados em
reticências vêm desmarcados, porque o formato não os distingue. Espaços e números de nota colados ao fim saem. Trechos
iguais no mesmo ponto do livro, a menos de espaços e pontuação, viram um só; fica o que tem nota útil. Nota igual ao
próprio trecho é ignorada.

**Frase do card.**
1. Se um destaque maior do mesmo parágrafo contém a expressão, a frase vem dele e é do livro (nos dois formatos: o link
   do `.md` também traz a posição).
2. Senão, a IA cria as frases. O pedido leva o título do livro e a nota do usuário como pista do sentido.
3. Um campo opcional "Frase do livro" permite colar a frase original; ela passa a ser a primeira linha.

As frases criadas pela IA aparecem identificadas como tal no Preparar.

**Citações.** Um destaque longo marcado pelo usuário vira um card com o próprio trecho na frente, inteiro, e a
tradução no verso; a IA não cria outros exemplos.

**IA.** Os destaques do Readest aparecem recolhidos no Preparar. O pedido só acontece ao abrir um deles, uma vez. Se
falhar, dá para tentar de novo ou preencher à mão.

**Internet.** Importar exige conexão: sem ela, o app não tem como saber com certeza o que já entrou.

**Erros.** Arquivo que não é do Readest, versão desconhecida ou sem destaques: aviso claro, nada gravado.

## Abordagens consideradas
- **Escolhida: importação própria, com frases da IA.** Funciona só com o arquivo exportado e não depende da área
  Livros. Perde a frase original quando ela não está em outro destaque.
- Buscar a frase real no EPUB: melhor contexto, mas o usuário não tem o arquivo.
- Tratar o arquivo como um texto do Estudar: reaproveita o leitor, mas os destaques soltos não formam um texto, e
  importar de novo mudaria as posições dos grifos.

## Decisões do construtor (minhas)
- Grifo comum, com `textId` `readest:<hash do livro>` e o título junto, como já é feito com os grifos das lições. Não
  há coleção nova; entra no backup e respeita as regras atuais do Firestore.
- O baralho do livro tem id fixo, feito do mesmo hash, para não duplicar entre aparelhos.
- Origem do card: `Livro: <título>`, o mesmo formato da área Livros, para a Biblioteca agrupar os dois.
- O arquivo é lido no aparelho e não é guardado. Só o destaque aberto, a nota e o título vão ao provedor de IA.
- A área Livros está em outra ramificação e também altera `prepare.mjs`, `Prepare.tsx` e `library.mjs`. O trabalho
  fica numa ramificação própria, e quem entrar por último resolve a junção.
- Testes com arquivos sintéticos nos dois formatos. Os arquivos reais são conferidos só no computador do usuário.
