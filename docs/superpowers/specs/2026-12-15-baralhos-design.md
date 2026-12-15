# Titan English — baralhos (design curto)

Data: 15/12/2026. Aprovado pelo usuário em conversa ("sim, pode"). Complementa `2026-12-14-titan-english-design.md`.

## Intenção
O usuário quer que os cards fiquem em baralhos, como no Titan Study: **um baralho por texto ou vídeo**, com o nome da fonte. **Subbaralhos ficam para depois**, mas a estrutura não pode impedi-los.

## Objetivos
- Cada card pertence a um baralho; Revisar abre numa tabela de baralhos e permite estudar um baralho ou tudo.
- Os 446 cards atuais entram em baralhos por nota do Obsidian, sem alterar datas de revisão.
- Cards criados depois (Preparar, etapa seguinte) caem no baralho da fonte.

## Fora do escopo (agora)
- Subbaralhos, mover baralho para dentro de outro.
- Limites diários por baralho (o limite de novos continua global).
- Leitor de textos, grifo, Preparar e vídeos (planos próprios, depois deste).

## Caminhos considerados
| Caminho | A favor | Contra | Decisão |
| --- | --- | --- | --- |
| A. Coleção `decks` + `deckId` no card | Renomear sem reescrever cards; `parentId` já previsto para subbaralhos | Coleção nova e migração | **Escolhido** |
| B. Derivar do campo `source` | Sem migração | Renomear exige reescrever cards; subbaralhos difíceis | Não |

## Dados
`users/{uid}/decks/{deckId}`: `{title, kind: 'note'|'text'|'video'|'manual', parentId: null, createdAt, updatedAt, deleted}`.
`cards.deckId`: id do baralho. Cards sem baralho aparecem em um baralho fixo `sem-baralho` ("Sem baralho").
Id de baralho de nota é determinístico (`note-` + hash do nome), para a migração ser idempotente e igual em todos os aparelhos.

## Comportamento
- **Migração:** ao abrir, se há card ativo sem `deckId`, cria os baralhos das notas e grava `deckId` (lotes de até 200). Não mexe em `srs`. Repetir não duplica.
- **Revisar:** tabela com Novos, A revisar, Disponíveis e Total por baralho, botão Estudar por linha e "Estudar tudo". Rota `#/revisar/<deckId>` estuda só aquele baralho.
- **Gestão:** renomear baralho; apagar baralho manda os cards para "Sem baralho" (nunca exclui cards); mover um card de baralho.
- **Backup/importação:** incluem `decks`; arquivos antigos sem `decks` continuam válidos.

## Anti-objetivos
Perder datas de revisão; duplicar cards ou baralhos ao migrar duas vezes; apagar cards ao apagar baralho.

## A critério do construtor (decididos por mim)
Migração automática ao abrir (idempotente) em vez de botão; "Sem baralho" como baralho fixo; contagens da tabela calculadas no aparelho a partir dos cards já carregados.
