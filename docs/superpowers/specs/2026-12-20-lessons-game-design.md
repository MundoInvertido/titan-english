# Lessons — modo de jogo (caminho, XP, meta do dia, ofensiva, comemoração)

Status: aprovado pelo usuário em 20/12/2026. Ele perguntou se dava para deixar as Lessons parecidas com o Duolingo, e respondeu "só prossiga" ao desenho proposto na conversa.

## Intenção
Fazer as Lessons puxarem a pessoa de volta todo dia, com as mecânicas desse tipo de app: um caminho com a próxima lição, XP por acerto, meta do dia, ofensiva e comemoração no acerto e no fim. O gênero é o mesmo, mas nada do Duolingo é copiado: nem nome, mascote, cores, sons, arte ou layout (nada de caminho em zigue-zague). O visual é o do Titan, com as variáveis do tema e as peças que o Music já tem.

## Objetivos
- **Caminho** nas trilhas Níveis (36) e Verbos irregulares (12): uma linha do tempo vertical com um nó por lição, sob os títulos dos grupos (A1, A2…). Cada nó mostra um estado:
  - **feita**: Praticada;
  - **atual**: a primeira aberta ainda não praticada;
  - **aberta**;
  - **trancada**.
- **Trava leve:** uma lição abre quando é a 1ª da trilha, quando a anterior está Praticada, quando a pessoa já a abriu antes (status diferente de Nova) ou quando fica até o ponto "Começar daqui" da trilha. Ao tocar numa trancada, a pessoa confirma "Liberar o caminho até aqui?". O ponto fica guardado e a lição abre.
- Phrasal verbs e Referência continuam em lista, como hoje.
- **XP:** 10 por passo certo. Terminar a sessão dá +10, e a sessão sem erro (com 3 passos ou mais contados) dá mais +20. Passo pulado não dá XP. O XP é próprio das Lessons (não é o do Music), com nível pela mesma regra do Music (`levelFromXp`).
- **Meta do dia:** 10, 20, 30 (padrão) ou 50 XP, escolhida na lista de Lessons. Uma barra mostra "Meta de hoje N/M XP". O dia segue o "Início do dia" dos Ajustes (`studyDay`).
- **Ofensiva:** a Constância do Início passa a contar o dia que teve revisão de cards **ou** XP nas Lessons. As Lessons mostram a mesma ofensiva.
- **Na sessão:**
  - som curto no acerto e no erro, com um botão Som para ligar e desligar (`titan-lessons-sound`);
  - um tremor leve no erro;
  - "+10 XP" subindo no acerto;
  - a frase de sequência (3, 5, 10…), a mesma do Music.
- **Tela final:** XP ganho, acerto, maior sequência, barra da meta, ofensiva e nível. Há confete quando a meta é batida nessa sessão ou quando a sessão não teve erro. A tela final atual (habilidades e "Praticar de novo") continua.

## Não-objetivos (ficam para depois)
- Corações ou vidas.
- Níveis de 1 a 5 por lição e revisão das lições fracas.
- Ranking e liga.
- Meta no Início.

## Anti-objetivos
- Prender quem já sabe o conteúdo: "Começar daqui" libera qualquer ponto do caminho.
- Mudar a montagem da sessão ou as regras de acerto da prática (spec 2026-12-20-lessons-practice).
- Som e animação ignorando "reduzir movimento" ou o botão Som.

## Dados
`users/{uid}/settings/lessons`:
- `xp` (incremento);
- `days.{AAAA-MM-DD}` (XP do dia, incremento);
- `goal`;
- `start.{trilha}` (índice do "Começar daqui");
- `updatedAt`.

As regras do Firestore são genéricas, então não muda nada nelas. Por decisão minha, isso fica fora do backup, como `settings/music`.

## Abordagens consideradas
| Abordagem | Troca | Decisão |
| --- | --- | --- |
| Pacote: caminho com trava leve + XP + meta + ofensiva + comemoração | o mais próximo do gênero sem punir | **escolhida** |
| Só XP e comemoração, sem caminho | barato, mas não diz "qual é a próxima" | não |
| Caminho com trava rígida e corações | mais "jogo", mas prende quem já sabe e irrita quem estuda sozinho | não |

## Decisões minhas (o usuário pode corrigir)
- O caminho é uma linha vertical com o título ao lado, não em zigue-zague.
- O XP é separado do Music.
- A meta padrão é 30 XP.
- O Início não ganha cartão novo: só a Constância passa a contar as lições, e o texto de ajuda muda.
- As revisões carregadas são as dos últimos 14 dias (como hoje). Por isso uma ofensiva feita só de revisões continua limitada a esses 14 dias, enquanto os dias de lição contam desde sempre.
