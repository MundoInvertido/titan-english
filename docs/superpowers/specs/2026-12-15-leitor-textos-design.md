# Titan English — leitor de textos e grifo (design curto)

Data: 15/12/2026. Aprovado pelo usuário em conversa ("sim"). Complementa `2026-12-14-titan-english-design.md` (seções 4.1, 4.2, 5 e 7).

## Intenção
O usuário lê textos em inglês no app e grifa o que não conhece. **Ao grifar, já vê a tradução e exemplos com a mesma expressão.** Depois, em Preparar (plano próprio), os grifos viram cards e ganham mais frases.

## Objetivos
- Colar um texto com título e lê-lo em parágrafos; o texto vira um baralho (tipo `text`) com o título dele.
- Selecionar um trecho dentro de um parágrafo, tocar **Grifar** e ver tradução + 2 a 3 exemplos.
- O grifo fica marcado no texto e guardado com a tradução e os exemplos (nada é pedido duas vezes).
- Voltar ao texto abre onde parou.

## Fora do escopo (agora)
Preparar (virar card, adicionar frases), vídeos, importar arquivo, editar texto depois de importado, voz do Gemini.

## Caminhos considerados
| Ponto | Escolhido | Descartado e por quê |
| --- | --- | --- |
| Tradução ao grifar | Gemini (Firebase AI Logic): vê a frase em volta e gera os exemplos | Google Tradutor por API: exige cobrança; endereço não oficial: viola termos e quebra |
| Google Tradutor / Context Reverso | Só links de consulta que abrem a aba com o trecho | Automação: sem API gratuita liberada |
| Onde ficam os grifos | Coleção própria `highlights` | Dentro do texto: concorre com o limite de 1 MB e com gravações simultâneas |
| Entrada do texto | Colar texto + título | Importar `.md`: depois |

## Dados (`users/{uid}/`)
- `texts/{id}`: `{title, deckId, partCount, readPos: {part, para}, createdAt, updatedAt, deleted}`
- `texts/{id}/parts/{n}`: `{paragraphs: string[]}`; cada parte com no máximo 300 mil bytes UTF-8
- `highlights/{id}`: `{textId, part, para, start, end, text, context, status: 'pending'|'done'|'error', translation, examples: [{en, pt}], createdAt, updatedAt, deleted}`; `start/end` em caracteres dentro do parágrafo
- O baralho do texto é criado junto (`createDeck(title, 'text')`).

## Comportamento
- **Limpeza:** texto colado perde sintaxe do Obsidian (`**`, `_`, `[[ ]]`, `![[ ]]`, títulos `#`, links) e é dividido por linhas em branco; parágrafos vazios saem.
- **Grifo:** só dentro de um parágrafo; seleção que cruza parágrafos é recusada com aviso; grifo que se sobrepõe a outro é recusado; espaços nas pontas da seleção são aparados.
- **Gemini:** pedido com expressão + frase de contexto; resposta em JSON com campos fixos (`translation`, `examples`); fora do formato é descartada e o grifo fica `error`. Sem internet ou sem cota: o grifo é salvo como `pending` e há botão "Traduzir de novo". Sem repetição automática sem fim.
- **Consulta externa:** cada grifo tem "Google Tradutor" e "Context Reverso" (links que abrem aba nova).
- **Privacidade:** no Gemini gratuito o Google pode usar o que é enviado; o app avisa ao criar o primeiro texto.

## Anti-objetivos
Perder grifos ao reabrir; grifo desalinhado (texto não é editado depois de importado); gastar a cota com pedidos repetidos para o mesmo grifo; travar o leitor se o Gemini falhar.

## A critério do construtor (meus)
Grifos em coleção própria (desvio da seção 5 da spec, que os punha em `texts`; `captures` deixa de ser necessária); modelo Gemini e ativação do AI Logic conferidos na execução; limite de 300 mil bytes por parte.
