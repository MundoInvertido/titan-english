# Ouvir o texto no leitor — desenho curto

Aprovação pendente. Data: 17/12/2026.

## Intenção
Em Estudar, ouvir o texto em inglês enquanto o lê, com a frase que está sendo falada destacada, para treinar a escuta e a pronúncia junto com a leitura. Deve ser grátis por padrão. A voz da OpenAI, de melhor qualidade, entra só quando o usuário escolhe.

## Objetivos
- Botão **Ouvir** no leitor. A leitura começa no parágrafo visível (a posição salva) e segue frase por frase até o fim da parte e, depois, nas partes seguintes.
- A frase que está tocando fica destacada e a tela rola para mantê-la visível.
- Controles: Pausar/Continuar, Parar e velocidade (0,8×, 1×, 1,2×).
- Com o leitor tocando, um toque numa frase continua a leitura dali.
- Chave **"Voz da OpenAI"**, que só aparece quando o provedor de voz compatível com OpenAI tem chave em Ajustes > Voz. A escolha fica gravada no aparelho.

## Fora do escopo
- Ouvir com a tela bloqueada ou em segundo plano: o navegador do celular pode pausar a fala.
- Escolher outra voz só para o leitor: ele usa a voz, o modelo e as instruções de Ajustes > Voz.
- Gemini e ElevenLabs no leitor: a cota é pequena ou o serviço pede pagamento.

## O que não pode acontecer
- Gastar com a OpenAI sem o usuário ter ligado a chave.
- A leitura parar por erro da OpenAI.
- Atrapalhar o Grifar: selecionar texto continua funcionando como hoje.

## Abordagens
1. **Só a voz do navegador.** Grátis e sem limite, mas a voz é robótica.
2. **Navegador com OpenAI opcional e cache no aparelho.** Escolhida pelo usuário.
3. **OpenAI com o áudio salvo no Firestore.** Descartada: cerca de 5 MB por texto lotaria o banco grátis.

## Como funciona
- **Frases.** Uma função pura divide o parágrafo em frases e devolve o início e o fim de cada uma. Ela não corta em abreviações comuns (Mr., Mrs., Dr., e.g., i.e., U.S.), em números decimais nem em reticências dentro da frase. Tem testes próprios.
- **Voz do navegador.** Cada frase vira uma fala `en-US` com a velocidade escolhida. O fim de uma fala dispara a próxima.
- **Voz da OpenAI.**
  - Cada frase usa o caminho que já existe (`synthesize('openai', …)`).
  - A frase seguinte é gerada enquanto a atual toca, para não haver pausa entre elas.
  - O MP3 fica guardado no IndexedDB do aparelho, com a voz, o modelo, as instruções e o texto como chave. Reler não custa de novo.
  - O cache tem um limite de cerca de 50 MB; quando passa, saem os áudios mais antigos.
- **Falha da OpenAI.** Qualquer erro (cota, chave, rede) faz o restante da sessão seguir com a voz do navegador. Um aviso curto aparece na barra.
- **Destaque.** O destaque usa a API de destaque do CSS (`CSS.highlights`) sobre o texto que já está na tela. Assim não há nova renderização e não há conflito com os grifos. Num navegador sem essa API, a leitura funciona sem o destaque.
- **Barra do player.** Fica fixa no topo do leitor, sem cobrir a barra do Grifar.

## Fica a critério de quem implementar
O visual da barra, seguindo o padrão do app: botões `btn quiet` e ícones lucide. Também a forma exata de mapear o toque para a frase (`caretPositionFromPoint`, com `caretRangeFromPoint` como reserva).
