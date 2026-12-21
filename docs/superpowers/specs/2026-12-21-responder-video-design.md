# Responder ao vídeo — desenho curto (2026-12-21)

## Por quê
Ideia do vídeo "Como eu fui de B1 pra C2" (S6Dz9a3tRTY): consumir para **produzir**, não só para entender
("assisted roleplay"), com **correção a cada frase** para não fixar erro. O Titan English treina entender e
repetir; falta produzir uma frase própria e receber a versão de um nativo. O usuário escolheu responder ao vídeo,
com perguntas do vídeo e da IA, num painel dentro do leitor (abordagem A).

## Objetivos
- No leitor de vídeo (Vídeos e aba Estudar do Music), parar numa pergunta e deixar o usuário responder em inglês,
  falando ou digitando.
- A IA devolve como um nativo diria, o que mudou e o que precisa para virar card.
- Criar card da resposta corrigida com um toque.

## Fora do escopo
- Guardar histórico das respostas (só o card, se o usuário criar).
- Textos sem vídeo (Textos) e Revisão.
- Nota de pronúncia da resposta (isso é o Falar).

## Anti-objetivos
- Atrapalhar a leitura normal: o modo vem desligado.
- Corrigir o que já está natural só para mostrar serviço: se está bom, dizer que está bom.

## Abordagens consideradas
- **A. Painel no leitor (escolhida):** chave "Parar nas perguntas" + botão "Responder aqui"; painel no
  rodapé. Produz no meio do que se consome; custo: mais um modo no leitor.
- B. Tela própria por vídeo: fluxo limpo, mas tira o usuário do vídeo e a IA teria de escolher os trechos antes.
- C. Reaproveitar o passo de Escrita das Lessons: rápido, mas só texto, sem português nem voz, e corrige como
  gramática de lição.

## Como funciona
1. **Parar nas perguntas** (chave junto de Repetir frase, lembrada em `localStorage`, desligada por padrão): com o
   vídeo tocando, ao terminar uma frase que termina com "?" (fim = tempo da frase seguinte), o vídeo pausa e abre o
   painel com essa frase como pergunta. Continuar retoma de onde parou; a mesma pergunta não para de novo na sessão.
2. **Responder aqui** (botão junto de Repetir frase; vale a frase em que o vídeo está, e tocar numa frase leva o vídeo até ela): a IA recebe o trecho (a frase e as ~6 anteriores) e devolve uma
   pergunta curta em inglês para o espectador (opinião, resumo, situação pessoal) com tradução em português.
3. **Painel:** pergunta (com Ouvir no vídeo), campo "Sua resposta em inglês" com **Falar** (gravação + transcrição
   pelo caminho do Falar: OpenAI, Gemini, navegador) ou digitar, e campo opcional "O que você queria dizer
   (português)". **Corrigir** manda à IA.
4. **Correção** (provedores de Ajustes, uma chamada): `ok` (já natural?), `natural` (como um nativo diria),
   `changes` (até 4 itens: trecho seu → trecho certo, motivo em português, uma linha), `pt`, `ipa`, `pron`
   (só letras do português, mesmo filtro `cleanPron`). A tela mostra sua frase, a natural com as partes novas
   destacadas, as mudanças, e os botões Ouvir (voz do navegador), Tentar de novo, Criar card, Continuar o vídeo.
5. **Criar card:** no baralho do vídeo; frente = frase natural; verso = IPA, pronúncia e português; notas = a
   pergunta e a sua tentativa; `video: {id, t}` da pergunta (Ouvir no vídeo na Revisão); `source` "Responder ·
   <título>"; `audioPending` (fila de voz). Id determinístico por texto + frase natural, sem duplicar.

## Onde fica (decisões do construtor, marcadas como minhas)
- Lógica pura e testada: detectar perguntas e o fim delas pelos tempos, montar o trecho de contexto, pedidos e
  leitura das respostas da IA (em `domain/`, junto do formato de `gemini-format.mjs`).
- Painel como componente próprio (`screens/AnswerVideo.tsx`), no estilo do painel do YouGlish.
- Sem chave de IA, "Responder aqui" e "Corrigir" mostram o erro do provedor de sempre; perguntas do vídeo ainda
  param e o usuário pode responder, mas sem correção não há card.
