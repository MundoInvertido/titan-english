# Ouvir em vídeos (YouGlish no leitor) — desenho curto

Data: 18/12/2026. Situação: aguardando aprovação.

## Intenção
Ao encontrar uma palavra ou expressão que quer aprender, o usuário quer ouvir pessoas reais dizendo-a em vídeos do YouTube e tentar repetir, vendo se acertou. Fica na etapa **Estudar**, não cria cards. Inspirado no YouGlish.

## Objetivos
- No leitor, com um trecho selecionado ou grifado, um botão **Ouvir em vídeos** abre os vídeos do YouGlish com aquela expressão, cada um começando no momento da fala, com a legenda.
- Embaixo do vídeo, **Falar**: o usuário repete e recebe a nota por palavras (verde, amarelo, vermelho), como no Falar da Revisão.

## Fora do escopo
- Criar cards, guardar histórico de notas, "Por que errei?" com IA.
- Estudar um vídeo do começo ao fim (é o projeto "Vídeos", depois deste).
- Busca nos vídeos do próprio usuário (complemento futuro, quando "Vídeos" existir).

## Anti-objetivos
- Pedir chave, conta, servidor ou cobrança.
- Mudar o visual do leitor além do botão e do painel novo.
- Guardar vídeos ou legendas do YouGlish (proibido pelos termos).

## Restrições
- Plano gratuito, sem servidor. O widget carrega `https://youglish.com/public/emb/widget.js` e é gratuito para uso educacional não comercial (leitura dos termos; não confirmado com o YouGlish).
- Termos do YouGlish: mostrar "Powered by YouGlish.com" sempre, player com pelo menos 200×200 px, não guardar conteúdo.
- Precisa de internet; offline o botão avisa e não abre.
- Outra conversa está mexendo no Falar (`screens/Speak.tsx`, `domain/speech.mjs`). Reaproveitar sem quebrar o que ela faz.

## Formas consideradas
- **A. Widget oficial do YouGlish + nosso Falar embaixo (escolhida pelo usuário).** Acervo enorme, sotaques, velocidade, próximo/anterior, e o evento `onCaptionChange` entrega a legenda atual para a nota. Depende do YouGlish e dos seus termos.
- **B. Buscar só nos vídeos que o usuário adicionar.** Independente, mas começa vazio e depende do projeto "Vídeos". Fica como complemento.
- Descartada: acervo próprio via YouTube (servidor na Cloudflare, chave da API do YouTube, busca de legenda frágil segundo o próprio Subtify).

## Como fica (decidido)
- O botão aparece no painel do trecho selecionado/grifado, junto de Google Tradutor e Context Reverso.
- Abre um painel (folha/modal no padrão do app) com o widget em inglês, título com a expressão, sotaque escolhido numa lista (Todos, EUA, Reino Unido, Austrália, Canadá…) e velocidade do próprio widget.
- **Falar** usa como alvo a legenda que está tocando (`onCaptionChange`, sem as marcas `[[[ ]]]`), com a opção **Só a expressão**. Ao falar, o vídeo pausa. Nota e cores vêm de `compareSpeech` (`domain/speech.mjs`) e o microfone de `listen` (`data/speech.ts`).

## Chamadas minhas (o usuário pode corrigir)
- Alvo padrão = a legenda inteira, porque repetir a frase toda treina a expressão no contexto; "Só a expressão" fica a um toque.
- O sotaque escolhido fica lembrado no aparelho (`localStorage`); padrão "Todos".
- A nota não é gravada em lugar nenhum.

## Deixado para quem constrói
- Se o Falar do painel é o `Speak` generalizado (alvo sem card) ou um componente leve usando as mesmas funções; preferir não mexer no `Speak` enquanto a outra conversa trabalha nele.
- Cores do widget a partir das variáveis do tema; comportamento no celular (os termos não falam de navegador móvel: testar).
- Erros do widget (`onError`, nenhum resultado) com mensagem simples.
