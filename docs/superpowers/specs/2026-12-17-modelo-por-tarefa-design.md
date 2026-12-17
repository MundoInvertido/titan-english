# IA com lista de reserva (Parte 2 do "modelo por tarefa") — desenho curto (17/12/2026)

Estado: **aprovado em 17/12/2026**.

## Intenção
Grifar e Gerar frases não podem parar quando a cota de um provedor acaba. A IA de texto passa a ter uma **lista em ordem**, como a de Voz; o app tenta o próximo sozinho. Tudo o mais gratuito possível.

## Decisões do usuário
- A pronúncia está boa (17/12): **não** há modelo separado para IPA e pronúncia. Ficam duas tarefas de texto, Grifar e Gerar frases, com **a mesma lista**.
- Tradução ao selecionar continua sem IA (Google, depois MyMemory). Voz já tem a lista dela (Parte 1).

## Abordagens
| | Abordagem | Custo |
| --- | --- | --- |
| A | **Uma lista para toda a IA de texto** (escolhida) | Simples; resolve a reserva, que é o problema real. |
| B | Uma lista por tarefa | Mais telas e escolhas sem ganho, já que a pronúncia não pede modelo próprio. |
| C | Só avisar e pedir para trocar à mão | Não atende: o usuário quer que continue funcionando sozinho. |

## Como funciona
- **Ajustes > Provedor de IA** vira lista: cada provedor com caixa "Usar", ↑ ↓, campos (chave, modelo, URL quando houver) e **Testar**; um **Salvar** só. Mesmo visual de Ajustes > Voz.
- **Ordem inicial** (*minha escolha*): o provedor que já está salvo em primeiro; se não for o Gemini pelo Firebase, ele entra logo depois como reserva grátis. Nada do que está salvo se perde.
- **Ao pedir:** tenta o primeiro da lista. Vai para o próximo, sem mostrar nada, quando: cota (429), internet ou servidor falhou, ou a resposta veio fora do formato. Chave recusada também passa adiante, e fica um aviso em Ajustes.
- **Cota esgotada:** o provedor fica de lado até a meia-noite (*minha escolha:* guardado só na memória da sessão; ao reabrir o app, tenta de novo).
- **Só se todos falharem** aparece erro na tela, com a mensagem do último.
- Chaves: onde já estão (`settings/providers`), fora do backup, nunca em log ou mensagem.

## Dados
`settings/providers` ganha `order: string[]`. O campo `llm` continua sendo lido para montar a ordem inicial de quem ainda não salvou a lista.

## Fora
Modelo por tarefa separado; reserva para a tradução ao selecionar (já existe); pagar por qualquer provedor.
