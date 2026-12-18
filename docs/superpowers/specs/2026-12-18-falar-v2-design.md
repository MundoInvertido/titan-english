# Falar, versão 2: o que copiar do Duolingo, do ELSA e do Google — desenho curto

Aprovação pendente. Data: 18/12/2026.

## Intenção
Deixar a prática de fala da Revisão com a sensação dos apps conhecidos: ver a voz enquanto fala, saber na hora o que saiu certo, entender o erro de uma palavra com um toque e repetir até acertar. Sem trocar o motor atual (OpenAI, com o Gemini e o navegador de reserva) e sem mudar o visual do Titan Study.

## Como a pesquisa foi feita
Não descompilamos nenhum aplicativo: os termos de uso proíbem, e o que importa aqui é o comportamento. A análise usou o que as empresas publicam e o que se vê usando os apps:
- **Duolingo** (blog oficial): botão de microfone "Toque para falar"; tartaruga que repete a frase devagar, com pausas entre as palavras; "Não posso falar agora", que pula os exercícios de fala; resposta imediata. Guias de terceiros (não confirmados pelo Duolingo) descrevem palavras que ficam verdes conforme são reconhecidas e um "passou perto" que aceita uma ou duas palavras não reconhecidas.
- **ELSA Speak** (blog e FAQ oficiais): cores por som (verde certo, amarelo quase, vermelho errado); nota de 0 a 100 num anel; notas separadas de pronúncia, fluência, entonação e sílaba tônica; tocar numa palavra mostra o detalhe; animação da boca e da língua; comparar a sua gravação com a de referência.
- **Google Search, "Praticar"** (blog oficial, 2019): depois de falar, mostra "parece que você disse" numa grafia simplificada e dá dica por sílaba.

## O que copiar (escolhido para caber no Titan English)

| # | Ideia | De onde | Como fica no Titan English |
| --- | --- | --- | --- |
| 1 | **Ver a voz enquanto fala** | Duolingo, ELSA | Durante a gravação, barras que sobem e descem com o volume do microfone, no lugar do texto "Gravando…". Mostra que o app está ouvindo e quando você parou. |
| 2 | **Três cores por palavra** | ELSA | Cada palavra fica verde (certa), amarela (quase: "savor" ouvido como "saver") ou vermelha (faltou ou outra palavra). O amarelo vem da semelhança das letras entre o esperado e o ouvido; não precisa de IA. |
| 3 | **Nota em anel** | ELSA | A nota vira um anel com o número dentro, na cor da faixa (verde a partir de 80, amarelo de 60 a 79, vermelho abaixo de 60). Com animação só de entrada, e nenhuma se o aparelho pedir menos movimento. |
| 4 | **Tocar numa palavra** | ELSA, Google | Abre um pequeno painel: "Esperado: *savor* · Soou como: *saver*", o IPA da palavra (quando o card tiver), botão para ouvir só a palavra e botão para ouvir devagar. |
| 5 | **Ouvir devagar** | Duolingo (tartaruga) | Ao lado de Ouvir, um botão com tartaruga que fala a frase a 0,6× (voz do navegador; o MP3 do card toca com `playbackRate` 0,7). |
| 6 | **Repetir até acertar** | Duolingo, ELSA | Depois da nota, o botão principal vira **Tentar de novo**. O app mostra a melhor nota da sessão ao lado da atual ("Melhor agora: 92%"). |
| 7 | **Passou perto** | Duolingo | Frases com até uma palavra amarela e nenhuma vermelha mostram "Quase perfeito" em vez de só a porcentagem. |
| 8 | **Comemorar acerto** | Duolingo | Nota de 90 ou mais: um som curto e uma vibração no celular (`navigator.vibrate`). Desligável em Ajustes e respeita o modo silencioso do aparelho. |

## O que fica de fora (e por quê)
- **Fluência, entonação e ritmo com nota própria** (ELSA e a imagem de exemplo): precisam medir tempo de cada palavra e altura da voz. A transcrição atual não dá isso de forma confiável. Fica para quando houver motor por som (a Pronunciada, depois do teste).
- **Nota por som e animação da boca** (ELSA): dependem do motor por som. Ficam com o desenho de "Sons difíceis".
- **"Não posso falar agora"** (Duolingo): na Revisão, Falar já é opcional.
- **XP, ligas e mascote**: não combinam com o app.

## O que não pode acontecer
- Mudar o agendamento do card por causa da nota (continua igual à versão 1).
- Mais gasto de IA: tudo desta versão é na tela, com os dados que a transcrição já traz.
- Cor como único sinal: o amarelo e o vermelho também levam sublinhado (pontilhado e ondulado).

## Como funciona
- **Comparação com "quase"** (`domain/speech.mjs`, com testes): o alinhamento passa a parear palavra esperada com palavra ouvida (distância de edição entre palavras, com custo de troca) e calcula a semelhança das letras de cada par. Semelhança de 0,6 ou mais vira `near` (amarelo). A nota conta `near` como meio acerto.
- **Barras da voz**: `AnalyserNode` sobre o microfone já aberto na gravação, desenhado num `<canvas>` a cada quadro. No modo só reconhecimento (sem gravação), as barras ficam paradas com o texto "Ouvindo…".
- **Painel da palavra**: abre abaixo da frase, sem modal; fecha com Esc ou tocando fora.
- **Ouvir devagar**: reaproveita `playCard` com um parâmetro de velocidade.
- **Comemoração**: um bipe curto gerado com `OscillatorNode` (sem arquivo de som) e `navigator.vibrate(30)`.

## Fica a critério de quem implementar
Tamanho e espaçamento do anel e das barras, seguindo os componentes e as cores do tema atual.
