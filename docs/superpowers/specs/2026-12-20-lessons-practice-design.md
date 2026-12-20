# Lessons — prática interativa (questões, escuta, fala, escrita)

Status: aprovado pelo usuário em 20/12/2026 ("Sequência misturada", sobre o desenho proposto na conversa).

## Intenção

O usuário quer lições "mais interativas, com a possibilidade de responder questões, testar o speaking, writing e listening dentro de cada lição". Hoje o Praticar só tem múltipla escolha, lacuna e um pouco de "ouvir e escrever". O objetivo é treinar as quatro habilidades no tema de cada lição, não só reconhecer a resposta certa.

## Objetivos
- Um **Praticar** por lição: sessão de cerca de 10 passos, **misturando** as habilidades, cada passo com o rótulo da habilidade (Questão, Escuta, Fala, Escrita).
- Vale para as lições da trilha e para as lições geradas (frases dos pontos).
- Resultado por habilidade ("Questões 3/4 · Escuta 2/3 · Fala 1/2 · Escrita 1/1"); Praticada com 80% no total (regra de hoje); o melhor resultado de cada habilidade fica guardado na lição.

## Não-objetivos
- Nada de remontar o pacote: escuta, fala e escrita são montadas na hora a partir dos exemplos (`examples`) ou dos pontos (`points`).
- Sem abas por habilidade (o usuário escolheu a sequência misturada).
- Sem nota de pronúncia por som (fica para a ideia da Pronunciada no handoff).

## Anti-objetivos
- Abrir uma lição da trilha continua sem chamar IA. A IA só entra quando a pessoa toca em "Corrigir com IA" ou "Dica de pronúncia", ou no passo de frase livre.
- Um passo que não pode rodar no aparelho (sem microfone, sem reconhecimento nem gravação, sem voz do navegador) é pulado e não conta no total, em vez de travar a sessão.

## A sessão
Montada por função pura a partir da lição (sorteio estável por lição + data, para não repetir a mesma ordem todo dia), intercalando as habilidades:
- **Questão** (até 4): os exercícios atuais (`mcq`, `fill`, `listen`).
- **Escuta** (até 3): 2 **ditados** (a frase toca na voz do navegador; a pessoa escreve; correção palavra por palavra com `compareSpeech`: certa, quase, faltou; acerto com nota ≥ 80) e 1 **"Qual frase você ouviu?"** com 4 frases da própria lição (ou de exemplos de outras quando faltarem).
- **Fala** (até 2): ler em voz alta uma frase; reconhecimento do navegador (ou gravação + transcrição, como na tela Falar); nota por palavra com `compareSpeech`, acerto com nota ≥ 70; "Ouvir de novo", "Tentar de novo" (conta a melhor tentativa) e "Dica de pronúncia" (IA por áudio, opcional, como no Falar).
- **Escrita** (1 ou 2): **traduzir** para o inglês a frase em português de um exemplo do Tatoeba; conferência sem IA por `compareSpeech` contra a frase de referência (acerto com nota ≥ 80); botão **Corrigir com IA** devolve o texto corrigido, se está certo e por quê (pt-BR). Passo de **frase livre** — "Escreva uma frase sua usando: <tema>" — nas lições de gramática (tema = título) e nas lições geradas (tema = alvo de um ponto, que não têm tradução); corrigido só pela IA (sem IA: mostra o motivo e o passo não conta).
- Teclado: teclas 1–4 nas opções, Enter confere e avança (como hoje). No celular, o microfone pelo mesmo caminho do Falar.

## Dados
- `users/{uid}/lessons/{id}` ganha `skills: {questions?, listening?, speaking?, writing?: {right, total}}` com o melhor resultado de cada habilidade (merge). `status`, `right`, `total` seguem como hoje (soma da sessão).
- Backup já leva a coleção inteira; nada muda nas regras do Firestore.

## Abordagens consideradas
| Abordagem | Troca | Decisão |
| --- | --- | --- |
| Sequência misturada por lição | mais parecido com app de idioma; um botão só | **escolhida pelo usuário** |
| Abas por habilidade | foco escolhido pela pessoa; menos fluxo | não |
| Exercícios novos gerados no pacote (build) | fixos e offline, mas exige remontar e não serve às lições geradas | não: montar na hora |

## Deixado para quem constrói
Visual dentro do padrão atual (`.notice`, `.btn`, `.answers`/`.lesson-options`, palavras coloridas como no Falar); textos novos em pt-BR curtos; reaproveitar `listen`/`transcribe`/`askFeedback` de `data/speech.ts` e o desenho de palavras da tela Falar.
