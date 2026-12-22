# Music: karaokê com nota — desenho curto

**Aprovado em 22/12/2026** (usuário escolheu "Cantar com nota" entre só cantar junto e cantar com nota).

## Por quê
Treinar a pronúncia cantando a música inteira, com retorno por verso, usando o que o Falar já faz (reconhecimento de voz do navegador + `compareSpeech`).

## O que fica
- Na tela antes do jogo, o grupo "Como responder" ganha **Cantar** ao lado de 4 opções e Digitar (guardado como os outros). Com Cantar escolhido, nível e vida somem e aparece o aviso: use fone de ouvido, senão o microfone ouve a própria música.
- **Começar** pede o microfone e toca o vídeo do começo, sem pausas, em palco (como o jogo). A letra aparece como no jogo (verso atual grande, anteriores e próximos), sem lacunas.
- O reconhecimento fica ligado o tempo todo (contínuo, religado sozinho se o navegador o parar). Cada trecho reconhecido guarda quando começou e terminou no tempo do vídeo.
- Cada verso é avaliado quando passa a janela dele (do começo do verso até o começo do seguinte + 1,5 s, porque o reconhecimento chega atrasado): o texto ouvido nessa janela vai para `compareSpeech`. O verso já cantado mostra as palavras certas em verde, quase em amarelo, faltando em vermelho, e a nota.
- Em cima: nota média até agora e "Verso n de N"; indicador do microfone (ouvindo / parado).
- Controles: Tela cheia e Sair. No fim da música, ou em Sair, o resultado: nota média, letra (S–D) e estrelas como no jogo, e a lista dos versos abaixo de 80 com as palavras que faltaram, cada uma com **Grifar** (vai para o Preparar, como no jogo).
- Sem XP e sem recorde por enquanto.
- Navegador sem reconhecimento de voz: aviso, sem começar.

## Abordagens
1. **Reconhecimento contínuo + janela por verso (escolhida)**: nota por verso sem interromper a música; gratuito, sem chave.
2. Pausar a cada verso para a pessoa cantar sozinha: quebra o karaokê.
3. Gravar e mandar para a IA no fim: custa chave e não dá retorno durante a música.

## Fica para o construtor
Visual no padrão do jogo (palco, `music-line`, cores de acerto/erro existentes).
