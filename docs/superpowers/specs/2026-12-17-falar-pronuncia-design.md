# Falar a frase e receber a nota — desenho curto

Aprovação pendente. Data: 17/12/2026.

## Intenção
Na Revisão, o usuário lê em voz alta a frase do card e o app diz quanto da fala estava certa, em porcentagem, palavra por palavra. Sob pedido, uma IA explica o que soou errado, em português e na notação de pronúncia do próprio usuário. Tudo grátis.

## Objetivos
- Botão **Falar** ao lado de **Ouvir**, na frente e no verso do card. Atalho: tecla `F`.
- Ao terminar a fala, aparece a **nota** (por exemplo **86%**) e a frase com cada palavra em verde (certa) ou vermelho (errada ou faltando).
- **Ouvir minha voz**: toca a gravação. Logo ao lado, o **Ouvir** de sempre toca o áudio do card, para comparar.
- **Por que errei?**: envia a gravação à IA, que responde com uma nota própria, as palavras com problema, o que soou e como corrigir, usando o IPA e a pronúncia do card.
- **Histórico**: cada tentativa guarda a nota. O verso mostra "Última fala: 86% · melhor: 92%".

## Fora do escopo
- Nota por fonema, ritmo e entonação com medida de verdade (Azure Pronunciation Assessment): abrir a conta no Azure exige cartão. Fica como opção futura, se o usuário decidir.
- Modelo de fonemas rodando no aparelho (como o Mimora): download de 300 MB a 1 GB.
- Falar no leitor (Estudar) e no Preparar. Primeiro só na Revisão.
- Gráfico de evolução no dashboard.

## O que não pode acontecer
- A nota da fala mudar o agendamento do card. O usuário continua respondendo Errei/Difícil/Bom/Fácil; um erro do reconhecedor nunca mexe na revisão espaçada.
- Gravar ou enviar áudio sem o usuário tocar em **Falar** ou **Por que errei?**.
- Guardar a gravação no Firestore. Ela fica só na memória da tela e some ao passar para o próximo card.
- Gastar cota de IA sem o toque em **Por que errei?**.

## Abordagens
1. **Só o reconhecimento de voz do navegador.** Grátis e instantâneo, mas mede se a fala foi *entendida*, não se foi bem pronunciada, e não explica o erro.
2. **Navegador para a nota, IA sob pedido para a explicação.** Recomendada e escolhida.
3. **Só a IA ouvindo o áudio.** Explica bem, mas gasta cota em toda tentativa, demora alguns segundos e a nota varia de uma vez para outra.

## Como funciona

### Camada 1: nota pelo navegador
- Usa `SpeechRecognition` (`webkitSpeechRecognition`) com `lang = 'en-US'`, uma frase por vez, sem resultados parciais e com até 5 alternativas.
- Ao mesmo tempo, `MediaRecorder` grava o microfone para **Ouvir minha voz** e para a camada 2.
- O alvo é a frente do card sem marcação (`**`), a mesma frase que o **Ouvir** fala.
- **Comparação** (função pura em `domain/speech.mjs`, com testes):
  - normaliza as duas frases: minúsculas, sem pontuação, apóstrofo reto, contrações equivalentes ("didn't" = "did not", "I'm" = "I am") e números de 0 a 20 escritos por extenso ("2" = "two");
  - alinha as palavras pela maior subsequência comum;
  - **nota = palavras do alvo reconhecidas ÷ palavras do alvo**, arredondada;
  - devolve, para cada palavra do alvo, `ok` ou `faltou`, e as palavras a mais que o reconhecedor ouviu.
- Entre as alternativas do reconhecedor, vale a de **maior nota**. O primeiro palpite dele costuma "consertar" a fala para uma frase comum, e a melhor alternativa é mais justa com quem falou certo.
- Silêncio, erro do microfone ou permissão negada mostram um aviso curto e não gravam tentativa.
- **Navegador sem `SpeechRecognition`** (Firefox, alguns iPhones): o botão **Falar** continua, só grava, e a nota passa a vir da camada 2, com um aviso de que ela usa a IA.

### Camada 2: "Por que errei?"
- Envia a gravação (`audio/webm` ou `audio/mp4`, o que o aparelho gerar), a frase, o IPA e a pronúncia do card.
- Só provedores que aceitam áudio: **Gemini pelo Firebase** e **Gemini com chave**, nessa ordem, com a mesma lógica de reserva de `runChain`. Os outros provedores ficam de fora nesta versão.
- Pede JSON fixo e curto:
  `{"score": 0-100, "words": [{"word": "...", "ok": true|false, "heard": "...", "tip": "..."}], "summary": "..."}`
  A dica usa letras do português, na mesma notação do campo Pronúncia do card.
- Resposta fora do formato é descartada, com aviso. Não há nova tentativa automática.
- Pedido e leitura da resposta em funções puras (`domain/speech.mjs`), com testes, no estilo de `gemini-format.mjs`.

### Histórico
- Coleção `users/{uid}/speech`, um documento por tentativa: `cardId`, `score`, `method` (`browser` ou `ai`), `at`. As regras atuais já cobrem coleções novas, sem deploy de regras.
- O verso do card lê as tentativas do card aberto e mostra a última e a melhor nota.
- Fica de fora do backup nesta versão (são notas, não conteúdo).

### Privacidade
- No Chrome e no Edge, o reconhecimento de voz envia o áudio ao Google ou à Microsoft. O Gemini gratuito pode usar o que recebe para melhorar os produtos. Um aviso de uma linha aparece na primeira vez que o usuário toca em **Falar**.

## Incertezas a conferir primeiro
- **Android:** o reconhecimento e o `MediaRecorder` podem não dividir o microfone. Se não dividirem, no Android a camada 1 dá a nota sem gravação; **Ouvir minha voz** e **Por que errei?** passam a pedir uma segunda fala, só gravada.
- **iPhone:** o suporte a `webkitSpeechRecognition` varia com a versão.
- **Gemini:** confirmar que o modelo do Firebase AI Logic aceita áudio inline no plano gratuito e quanto da cota cada pedido gasta.

## Fica a critério de quem implementar
O visual do resultado, seguindo o padrão do app (`btn quiet`, ícones lucide, cores do tema para certo e errado), e o tempo máximo de gravação (sugestão: 15 segundos).
