# Cards — barra gamificada, com XP e nível próprios

Status: aprovado pelo usuário em 24/12/2026 (desenho na conversa; escolha "XP separado").

## Intenção
Dar mais vontade de terminar os cards do dia, com as peças visuais que as Lessons e o Music já têm.

## O que faz
- **Barra** grossa com degradê, marcas de etapa e troféu no fim; na linha de cima: estudados, faltam, dias seguidos, nível, tempo e botão de som (`titan-cards-sound`).
- **Etapas** em 25%, 50% e 75%; com menos de 8 cards, só 50%. Ao cruzar uma: som e frase curta. Etapa acesa não apaga nem comemora de novo se a barra recuar. Só comemora depois de uma resposta dada nesta tela.
- **XP:** +2 na primeira resposta do card no dia, igual para qualquer nota. +10 ao terminar um estudo, uma vez por dia. Nível pela regra do Music (`levelFromXp`).
- **Fim:** confete (uma vez), cards, tempo, XP de hoje e nível.
- **Só treinar:** barra e festa, sem XP.

## Não-objetivos
Meta em XP para os cards (a meta é terminar os do dia), ranking, vidas, qualquer mudança no XP das Lessons.

## Anti-objetivos
XP que dependa da nota (incentivaria marcar melhor do que foi e estragaria o agendamento); animação que ignore "reduzir movimento".

## Dados
`users/{uid}/settings/cards`: `xp`, `days.{AAAA-MM-DD}`, `bonusDay`, `updatedAt`. O XP vai no mesmo lote da resposta. Regras do Firestore não mudam; fora do backup, como o das Lessons.

## Abordagens
XP somado ao das Lessons; só a barra, sem XP; **XP separado (escolhida)**: não mexe na meta das Lessons, em troca de um placar a mais.
