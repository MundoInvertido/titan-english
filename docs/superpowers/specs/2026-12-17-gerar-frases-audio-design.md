# Gerar frases com áudio e modelo por tarefa — desenho (17/12/2026)

Estado: **aprovado em 17/12/2026**, com o reforço do usuário: "quando as cotas dos modelos acabarem, usa a forma grátis básica" (voz do navegador). Nada foi construído. Duas partes, planejadas e construídas em ordem: a Parte 1 (botão único e áudio) primeiro, a Parte 2 (modelo por tarefa) depois.

## 1. Intenção e porquê
O usuário quer, no Preparar, **um único botão "Gerar frases"** que já entregue frases novas com tradução (expressão entre `**`), IPA, pronúncia e **áudio**. Esse é o objetivo final. Tudo deve ser **o mais gratuito possível**, sem cartão de crédito.

Decisões anteriores que continuam valendo (conversa de 14 a 16/12 e `2026-12-14-titan-english-design.md`, seções 7 e 9):
- Voz do Gemini (`gemini-3.8-flash-tts`, pelo Firebase AI Logic), gerada uma vez, comprimida em MP3 no navegador e guardada com o card (`audio/{cardId}` em base64, limite de 700 KB; a frase medida ficou em ~18 KB).
- Sem áudio guardado, a Revisão toca com a voz do navegador (`playCard` em `Review.tsx`).
- Plano gratuito. Limite medido da voz do Gemini: **10 áudios por dia e 3 por minuto, por modelo de voz**.

## 2. Objetivos, não objetivos, antiobjetivos
**Objetivos:** um botão no lugar de dois; áudio sem clique extra; nunca travar a criação de cards por falta de áudio; manter-se no gratuito; mostrar quanto da cota do dia foi usada.

**Não objetivos:** ler o texto inteiro em voz alta no leitor (fica para depois); vídeos; voz paga; DeepL e Edge TTS.

**Antiobjetivos (seria falha mesmo funcionando):** pedir cartão; mostrar ou registrar uma chave; apagar ou regerar áudio já salvo; bloquear **Criar cards** esperando áudio.

## 3. Restrições (verificadas)
- Edge TTS descartado: no navegador só funciona dentro do Edge, serviço não oficial, licença AGPL.
- CORS (teste de 17/12, só verificação, sem chave): aceitam chamada direta do site OpenAI `/v1/audio/speech`, ElevenLabs `/v1/text-to-speech/…`, Gemini `…:generateContent` (com `x-goog-api-key`); Groq e OpenRouter também respondem à verificação, mas não confirmei que tenham voz em inglês.
- **Não verificado:** a cota grátis do ElevenLabs (lembro de ~10 mil caracteres por mês) e se o dia da cota do Gemini zera à meia-noite do Pacífico; o formato real devolvido por cada serviço (precisa de chave); o tamanho dos MP3 do ElevenLabs.
- Azure, AWS Polly e Google Cloud têm cota grátis, mas pedem cartão: ficam fora.

## 4. Abordagens consideradas (Parte 1)
| | Abordagem | Custo e risco |
| --- | --- | --- |
| A | **Só Gemini do projeto + voz do navegador** | Mais simples. 10 áudios/dia: o resto fica sem arquivo por dias. |
| B | **Camadas de provedores de voz, com fila automática** (escolhida) | Mais código (lista de provedores, fila, contador). Soma as cotas grátis e o usuário não clica em nada. |
| C | Voz neural local no navegador (tipo Kokoro) | Grátis e sem limite, mas download grande, lenta no celular, qualidade não medida. Fica como camada futura, só após um teste descartável. |

Escolha: **B**, por ser a que melhor entrega "um botão, áudio sem esforço" sem pagar. O usuário disse "prossiga" sobre essa proposta. A (voz do navegador) é sempre a última camada, então não se perde nada.

## 5. Parte 1 — como funciona

**5.1 Botão único.** "Gerar frases" substitui "Gerar IPA, pronúncia e destaque com IA" e "Gerar mais frases com IA". Uma única chamada à IA devolve, para cada frase: inglês, português com a expressão em `**`, IPA da frase inteira e pronúncia em letras do português. Já faz isso para as frases novas e para as existentes que ainda estão incompletas. As regras de `gemini-format.mjs` (`cleanPron`, IPA entre barras) não mudam. *Minha escolha:* a geração automática ao abrir um grifo, que existe hoje, continua, para não pedir clique.

**5.2 Quando o áudio nasce.** Não na geração. O áudio é pedido **depois de Criar cards**, só para as frases que viraram card (poupa a cota de 10/dia). O card nasce com `audio: false`, marcado como pendente, e entra na fila.

**5.3 Fila de áudio.** Roda enquanto o app está aberto, um áudio por vez, com pelo menos 20 s entre pedidos (3 por minuto). Para cada card pendente, tenta os provedores de voz na ordem. Sucesso: grava `audio/{cardId}`, marca `audio: true`. Erro de cota: pula para o próximo provedor e lembra que aquele está esgotado até o dia seguinte. Se todos estiverem esgotados, os cards seguem pendentes com a voz do navegador, e a fila continua na próxima abertura do app. Frase já com áudio nunca é regerada.

**5.4 Provedores de voz** (tentados nesta ordem; só entram os configurados):
1. Gemini do projeto, pelo Firebase (sem chave).
2. Gemini com a chave do usuário (reaproveita a chave já cadastrada).
3. ElevenLabs (chave e voz do usuário).
4. Endereço compatível com OpenAI `/v1/audio/speech` (OpenAI, endereço próprio).
5. Voz do navegador (sem arquivo; é o que a Revisão já faz).
As chaves ficam onde as outras já ficam (`settings/providers`), não entram no backup e nunca vão para log ou mensagem.

**5.5 Conversão.** O Gemini devolve áudio bruto (PCM); o site o comprime em MP3 no navegador antes de gravar. ElevenLabs e a rota tipo OpenAI devolvem MP3 pronto. Se o MP3 passar de 700 KB, não grava e conta como falha daquela frase.

**5.6 Ajustes.** Uma seção "Voz": ordem dos provedores, campos de cada um, botão Testar, e o contador "Áudios de hoje: 4 de 10 (Gemini)". Cards sem áudio mostram um indicador discreto na lista de baralhos ("3 aguardando áudio").

**5.7 Dados.** `cards/{id}.audio` já existe. Novo: `audioPending: boolean` no card e um documento `settings/audioUsage` com `{day, counts}` por provedor. Regras do Firestore genéricas: sem deploy de regras.

## 6. Parte 2 — modelo por tarefa (desenho em linhas gerais; vira desenho próprio depois)
Tarefas: **tradução rápida** (Google, sem IA), **gerar frases** (texto), **IPA e pronúncia** (texto, pede modelo mais forte) e **voz**. Para cada tarefa, o usuário define uma **lista ordenada** entre os provedores já configurados. Uma função única `run(tarefa, pedido)` tenta cada um; em erro de cota, rede ou formato inesperado, passa ao próximo; em chave recusada, avisa e passa ao próximo. Um provedor esgotado fica de lado por um tempo (em memória; para a voz, até o dia seguinte). O campo atual `llm` vira o padrão de todas as tarefas, sem perder o que já está salvo. A Parte 1 já nasce com a lista de voz, então a Parte 2 generaliza o que ela cria.

## 7. A decidir pelo construtor (minhas escolhas, marcadas)
- *Minha escolha:* biblioteca de MP3 no navegador (candidata `lamejs`, licença LGPL a conferir antes de instalar).
- *Minha escolha:* intervalo de 20 s entre pedidos de voz.
- *Minha escolha:* o contador do dia usa a data local do usuário; se a cota real zerar em outro horário, o 429 do provedor manda: o app marca como esgotado e tenta no dia seguinte.
- Primeiro passo do plano: medir de verdade o tamanho do MP3 e a cota do Gemini no projeto `titan-english-85164`, antes de escrever a fila.

## 8. Fora desta entrega
Ler texto em voz alta no leitor, destaque da frase, velocidade, vídeos, voz local (Kokoro), subbaralhos.
