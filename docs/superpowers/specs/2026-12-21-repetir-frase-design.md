# Repetir qualquer frase do vídeo (shadowing) — desenho curto (2026-12-21)

## Por quê
Continuação do Responder ao vídeo: além de responder às perguntas, o usuário quer parar em qualquer frase e
repeti-la em voz alta, imitando ritmo e pronúncia do vídeo, com nota. Aprovado com "prossiga".

## Objetivos
- No leitor de vídeo, um seletor **Parar:** Desligado / Nas perguntas / Em cada frase (substitui a chave
  "Parar nas perguntas"; `titan-answer-stop` = `questions` | `every`, o antigo `on` vale `questions`).
- **Em cada frase:** o vídeo pausa no fim de toda frase com 4+ palavras e abre o painel **Repita**.
- Botão **Repetir esta**: abre o mesmo painel para a frase em que o vídeo está, com qualquer opção do seletor.
- **Nas perguntas:** continua com o painel "Sua vez".

## Painel Repita
Frase em inglês; **Ouvir de novo** (o trecho do vídeo, pausa no fim), **Devagar** (o trecho a 0,75×),
**Falar** → nota em anel e palavras verde/amarelo/vermelho (como no Ouvir em vídeos; com chave da OpenAI e
gravação, a transcrição remota como no Falar; senão o reconhecimento do navegador), **Grifar a frase** (vira grifo
da frase inteira e vai ao Preparar) e **Continuar** (Enter; Esc também). Tecla R = Ouvir de novo. Nada é guardado.

## Fora do escopo
Histórico de notas, card direto (passa pelo Preparar), a análise "Por que errei?".

## Abordagens consideradas
- **Escolhida:** generalizar as paradas (`sentenceStops` com filtro) e um painel novo ao lado do "Sua vez".
- Reaproveitar o componente da tela Falar: depende de card (IPA, histórico), não serve para frase solta.
- Usar o Repetir frase (loop) com microfone: o vídeo não para, a fala se mistura com o áudio.

## Decisões do construtor (minhas)
- Mínimo de 4 palavras por frase para parar no modo "Em cada frase".
- `Seek` ganha `rate` opcional (o player chama `setPlaybackRate`, volta a 1 no Continuar).
- O anel de nota sai do `HearVideos` para ser usado também no painel novo.
