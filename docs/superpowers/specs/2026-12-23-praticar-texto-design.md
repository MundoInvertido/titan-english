# Repetir e responder nos textos — desenho curto (2026-12-23)

## Por quê
Os vídeos já param para o usuário repetir a frase (painel Repita) e responder perguntas (painel Sua vez). O usuário
pediu o mesmo no estudo por texto. Leitura nossa do motivo: praticar a fala com qualquer texto, sem depender de vídeo.
Aprovado em 23/12, com perguntas da IA por parágrafo.

## Objetivos
- No leitor de textos sem vídeo, uma barra no topo: **Parar:** Desligado / Em cada frase / Perguntas por parágrafo,
  mais **Repetir esta** e **Responder aqui**. Desligado por padrão; escolha lembrada, separada da dos vídeos.
- **Em cada frase:** a voz do leitor lê uma frase, para e abre o Repita. Continuar lê a próxima e abre de novo.
  Frases com menos de 4 palavras são lidas sem parar.
- **Perguntas por parágrafo:** a voz lê o parágrafo, para, e a IA pergunta sobre ele no Sua vez. Parágrafos muito
  curtos se juntam ao seguinte. Uma chamada de IA por parada.
- **Lendo em silêncio:** tocar numa frase a marca; Repetir esta e Responder aqui valem para ela. Sem marca, vale a
  primeira visível.
- **Ouvir de novo** e **Devagar** usam a voz escolhida no leitor (navegador ou OpenAI).
- **Fechar:** a leitura segue sem abrir o painel; as paradas voltam ao tocar em Ouvir de novo.
- **Criar card** funciona sem vídeo: baralho do texto, origem "Texto" na Biblioteca.
- Falha da IA: o painel mostra o erro e deixa continuar.

## Fora do escopo
Histórico de notas e respostas; mudar o comportamento dos vídeos; parar nas frases com "?" do próprio texto.

## Anti-objetivos
Atrapalhar a leitura normal; gastar IA sem o usuário ter ligado o modo ou tocado em Responder aqui.

## Abordagens consideradas
- **Escolhida:** adaptar os dois painéis atuais e fazer a voz do leitor parar nos pontos certos.
- Tela separada de prática: tira o usuário do texto.
- Painéis novos só para textos: duplicam microfone, nota, correção e card.

## Decisões do construtor (minhas)
- A parada é decidida no fim de cada frase falada, não por tempo: texto não tem tempos.
- Parágrafo "muito curto": menos de 12 palavras somadas desde a última pergunta. O fim da parte sempre pergunta, se
  houver pelo menos 4 palavras.
- Card sem vídeo não leva o campo `video`, e `source` começa com "Texto:".
