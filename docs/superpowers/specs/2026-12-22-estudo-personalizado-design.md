# Estudo personalizado: design

Data: 2026-12-22. Situação: aguardando aprovação.

## Intenção

Trazer para o Titan English o "Estudo personalizado" (Custom Study) do Anki. É um jeito de estudar fora da fila do dia, nos dias em que o usuário quer estudar mais. As situações que ele confirmou:

- **sobrou tempo:** quer mais cards hoje;
- **prova chegando:** quer revisar antes da data;
- **cards que erra muito:** quer repassar os esquecidos;
- **mais cards de um baralho:** quer estudar mais cards de um baralho do que o agendado.

## Como o Anki faz (referência)

O manual do Anki (docs.ankiweb.net, Filtered Decks) descreve seis opções:

- aumentar o limite de novos de hoje;
- aumentar o limite de revisões de hoje;
- revisar os esquecidos dos últimos N dias;
- revisar adiantado (cards que vencem nos próximos N dias);
- pré-visualizar novos;
- estudar por situação, com um limite de cards.

O Anki monta um baralho temporário. Por padrão, as respostas reagendam os cards normalmente. Sem essa opção, ele entra em modo de pré-visualização e os cards voltam exatamente como estavam.

## Objetivos

- Abrir um estudo personalizado a partir de um baralho, de "Todos os baralhos" ou do resultado de um filtro da Biblioteca.
- Oferecer cinco tipos de sessão: mais novos, mais revisões, esquecidos, adiantar e por situação.
- **As respostas contam por padrão (decidido pelo usuário).** Uma caixinha "Só treinar (não mudar o agendamento)", marcada por sessão, estuda sem gravar nada.
- O estudo extra não consome os limites do dia.
- Reaproveitar a tela de Revisão (áudio, fala, dicas, vídeo, atalhos).

## Fora do escopo

- **Sincronizar entre aparelhos:** a sessão fica no aparelho onde começou (abordagem escolhida).
- Guardar modelos de sessão, as nove ordens do Anki e a sintaxe de busca de baralhos filtrados.
- Mudar o baralho de qualquer card.

## O que não pode acontecer (anti-objetivos)

- Um card ficar preso, sumir da fila normal ou mudar de baralho por causa de uma sessão.
- Com "Só treinar" marcado, gravar qualquer coisa no banco.
- O estudo extra encolher a fila normal do dia: por exemplo, estudar 20 novos extras e depois a Revisão normal não mostrar novos.

## Abordagens consideradas

1. **Sessão montada na hora, guardada no aparelho (escolhida pelo usuário).** A sessão é uma lista de ids de cards no `localStorage`, estudada na tela de Revisão. Nada é gravado além das respostas que contam. Custo: a sessão não passa para outro aparelho.
2. **Baralho filtrado gravado no Firestore.** Sincroniza entre aparelhos, mas exige mais gravações e traz o risco de cards presos no baralho temporário.
3. **Só aumentar os limites de hoje por baralho.** É simples, mas cobre apenas "mais cards hoje".

## O design

### Onde se abre

- **Revisar, lista de baralhos:**
  - um botão "Estudo personalizado" ao lado de "Estudar tudo" usa todos os baralhos;
  - cada linha ganha um botão de ícone ("Estudo personalizado de <baralho>") que usa os mesmos cards do botão "Estudar" daquela linha.
- **Revisar, tela "Nada para revisar agora":** um botão "Estudo personalizado" para o mesmo escopo. É onde o Anki o oferece.
- **Biblioteca:** um botão "Estudar estes cards" usa a lista filtrada e buscada que está na tela. Fica desabilitado no grupo Lixeira e quando a lista está vazia.

### A janela "Estudo personalizado"

A janela é um `<dialog>` modal com estas partes:

- o escopo no título, por exemplo "Estudo personalizado · Sermão X";
- a escolha do tipo, em botões de opção;
- o campo numérico daquele tipo;
- a caixinha "Só treinar (não mudar o agendamento)";
- a contagem ao vivo: "N cards nesta sessão";
- os botões "Começar" (desabilitado quando N = 0) e "Cancelar".

| Tipo | Campo (padrão, mín–máx) | Quais cards |
|---|---|---|
| Mais cards novos | quantos (10, 1–200) | cards novos do escopo **que não estão na fila de hoje**, na mesma ordem da fila normal. Ignora a regra de um novo por expressão por dia. |
| Mais revisões | quantas (50, 1–500) | cards em revisão (estado 2) vencidos do escopo que ficaram fora da fila de hoje por causa do limite, do mais vencido ao menos vencido. |
| Esquecidos | últimos N dias (1, 1–14) | cards do escopo com pelo menos uma resposta "Muito difícil" registrada nesses dias, do erro mais recente ao mais antigo. O máximo é 14 porque o app só carrega 14 dias de respostas. |
| Adiantar | próximos N dias (1, 1–30) | cards do escopo com data de revisão depois de agora e até N dias à frente, em qualquer estado menos novo, da data mais próxima à mais distante. Aviso abaixo: "Revisar antes da hora fixa menos. Use em véspera de prova, não todo dia." |
| Por situação | situação (Novos, Vencidos, Todos) + limite (50, 1–500) | Novos: na mesma ordem da fila normal. Vencidos: qualquer card vencido, de qualquer estado. Todos: todo o escopo, embaralhado. |

Na Biblioteca, a janela não mostra os tipos. Mostra "N cards da Biblioteca" (os primeiros N da lista, na ordem da tela, com limite de 1–500 e padrão de 200), a caixinha "Só treinar" e "Começar".

Cards na lixeira nunca entram. Ao abrir a janela, o tipo escolhido é "Mais cards novos" e "Só treinar" vem desmarcada.

### A sessão

- **Formato:** `{id, title, scope, kind, train: boolean, cardIds: string[], answered: string[], createdAt}`, guardado em `localStorage` (chave `titan.customStudy`).
- **Uma sessão por vez.** Começar outra com uma sessão em aberto pede confirmação: "Trocar a sessão atual (N restantes)?".
- **Rota:** `#/revisar/personalizado`. A tela de Revisão recebe a sessão no lugar da fila do dia.
- **Cabeçalho:** "← Baralhos · Estudo personalizado · <título> · N restantes", com a marca "Só treinar" quando for o caso e um botão "Encerrar".
- **Encerrar:** pede confirmação e apaga a sessão. Os cards já respondidos ficam como ficaram.
- **Na lista de baralhos:** enquanto houver uma sessão em aberto, um aviso no topo diz "Estudo personalizado em andamento: N restantes" e mostra o botão "Continuar".
- **Recarregar a página:** a sessão continua no mesmo aparelho.
- **Cards que somem:** um card apagado ou ausente sai da sessão sem aviso.

**Com as respostas contando (padrão):**

- Cada resposta usa o mesmo `answerCard` de hoje: FSRS, baralho e passos de aprendizado do próprio card. O log ganha `custom: true`.
- O card sai da sessão quando é respondido, a menos que fique em aprendizado ou reaprendizado (estado 1 ou 3). Nesse caso, volta à sessão quando vencer, como na fila normal.
- **Ordem a cada passo:**
  1. cards da sessão em aprendizado já vencidos;
  2. os ainda não respondidos, na ordem da sessão.
- Se só restarem cards em aprendizado esperando, aparece "Volta em N min" com o botão "Encerrar".
- **Botões:** os cinco de sempre, com os intervalos reais.

**Com "Só treinar":**

- Nada é gravado: nem o card, nem o log.
- Dois botões: "Errei" (atalho 1) e "Acertei" (atalho 2).
- "Errei" devolve o card à sessão três cards depois, ou ao fim se houver menos que três.
- "Acertei" tira o card da sessão.
- O progresso (`answered` e a ordem) fica só no `localStorage`.

**Fim da sessão:** "Sessão concluída: N cards estudados", com um link "← Baralhos". A sessão é apagada.

### Limites do dia

`buildQueue` passa a ignorar logs com `custom: true` ao contar os novos e as revisões de hoje. Assim, o estudo extra não encolhe a fila normal.

Um card novo estudado na sessão vira "aprendendo". Se ele vencer de novo hoje, aparece na fila normal como qualquer card em aprendizado, que não tem limite. Esse é o comportamento esperado.

Logs antigos não têm `custom` e continuam contando.

### Onde fica a lógica

- **`app/src/domain/custom-study.mjs`** (novo; funções puras, testadas com `node --test`):
  - escolher os cards de cada tipo;
  - montar a sessão;
  - calcular o próximo card;
  - aplicar "Errei" e "Acertei" do treino;
  - limpar ids que não existem mais.
- **`app/src/domain/queue.mjs`:** ignorar `custom: true` na contagem do dia.
- **`app/src/data/cards.ts`:** `answerCard` aceita a marca `custom` e a grava no log. As regras do Firestore já aceitam campos novos em `reviews`.
- **Interface:**
  - a janela, num componente próprio;
  - a Revisão aceita uma sessão no lugar da fila;
  - os botões novos nos Baralhos, na tela vazia da Revisão e na Biblioteca;
  - a rota em `main.tsx`.

## O que fica para o construtor

- Os nomes internos das funções e do componente.
- O estilo da janela, seguindo os padrões já usados no app (botões `.btn`, campos e cores do tema).
- O texto exato de mensagens menores, no tom das que já existem.

## Decisões minhas (para conferir)

- Estudo extra não consome os limites do dia (marca `custom` no log).
- No "Só treinar", dois botões (Errei e Acertei) no lugar dos cinco, porque nada é agendado.
- "Esquecidos" conta só respostas "Muito difícil" e vai até 14 dias.
- "Mais novos" e "Mais revisões" pegam só cards que ficaram fora da fila de hoje.
- "Todos" é embaralhado. As outras situações seguem a ordem natural.
- A Biblioteca usa até 500 cards da lista, com 200 por padrão.
- Uma sessão por vez.
