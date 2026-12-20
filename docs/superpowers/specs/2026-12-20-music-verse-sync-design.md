# Music: ajustar a letra verso por verso — desenho curto

**Aprovado em 20/12/2026** ("pode fazer assim", com a mudança: fora do jogo, ao adicionar a música e depois, se o teste não ficar bom).

## Por quê
Letras do LRCLIB às vezes chegam deslocadas do clipe (Take Me to the River: 2,1 s). O ajuste geral (`music.offset`) só move tudo junto; quando só alguns versos ficam fora, não resolve. O app não ouve o vídeo (iframe de outra origem), então a correção fina é do usuário, e precisa ficar salva.

## O que fica
- Uma aba **Ajustar versos** na página da música (`#/musicas/<id>/ajustar`), ao lado de Jogar e Estudar. **Nada muda no jogo** (a Sincronia de lá continua como está).
- Ao criar uma música com tempos vindos do LRCLIB ou de LRC colado, o app abre direto essa aba. Música pela legenda do vídeo abre em Jogar, como hoje.
- Na aba: o vídeo, **Mover tudo −0,5 / +0,5 s** (o ajuste geral), e a lista de versos com **▶** (toca a partir do verso), o tempo e **−0,1 / +0,1**. O verso que está tocando fica destacado.
- **Marcar tocando**: toca a partir do verso escolhido; cada toque no botão grande (ou a tecla espaço) marca o começo do verso da vez, e os seguintes andam junto com ele, para continuar coerentes se parar no meio.
- Um verso nunca passa do anterior nem do seguinte (mínimo 0,1 s entre eles) com −0,1 / +0,1.
- **Salvar** grava os novos tempos na parte da música (com as frases internas recalculadas como na criação), zera o ajuste geral (já embutido) e marca `music.synced`. Jogo, leitura e cartões passam a usá-los sem mudança.
- Na primeira gravação, os tempos originais ficam guardados (`origTimes` na parte). **Voltar ao original** restaura esses tempos e zera o ajuste geral.
- **Está certo, jogar** leva à aba Jogar.

## Abordagens
1. **Regravar os tempos da própria parte (escolhida)**: todos os leitores dos tempos já funcionam sem mudança.
2. Guardar só correções por verso e aplicá-las em cada leitor (jogo, leitura, preparar): mais lugares para errar.
3. Ajuste dentro do jogo: o usuário não quer.

## Fica para o construtor
Visual no padrão do Music (botões `music-ctl`, cartões existentes). Sem atraso de reação descontado no toque.
