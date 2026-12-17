# Preparar: grifos viram cards (desenho curto)

Aprovado pelo usuário em 2026-12-17. Etapa 2 do fluxo Estudar → Preparar → Revisar.

## Por quê
O grifo já guarda tradução e 3 exemplos, mas nada vira estudo. Preparar fecha o ciclo: o que foi grifado vira card no baralho do texto.

## Objetivos
- Lista dos grifos ainda sem card, agrupados por texto.
- Escolher quais frases viram card: a frase do texto e os 3 exemplos (a do texto vem marcada).
- Acrescentar frases próprias (inglês + português), por exemplo coladas do Context Reverso, como mais cards da mesma expressão.
- Pronúncia escrita (à brasileira) e IPA da expressão, editáveis, no verso de todos os cards da expressão.
- Descartar um grifo sem criar card (o grifo continua no texto).

## Não objetivos
- Áudio dos cards (plano de voz, próxima etapa).
- Gerar frases extras com IA além das 3 do grifo.
- Subbaralhos.

## Abordagens consideradas
1. Criar cards direto ao grifar: contraria a decisão anterior (o grifo só guarda; o card nasce em Preparar).
2. Tela Preparar com lista, caixas de marcação e Criar cards (escolhida).
3. Fila de um grifo por vez: mais lenta para quem grifa muito.

## Decisões
- Frente: frase em inglês com a expressão em **negrito**. Verso: tradução em português. Pronúncia e IPA nos campos já existentes do card. Origem: "Texto: <título>".
- Para a frase do texto, o verso usa a tradução da expressão (a IA não traduz a frase inteira); fica editável.
- Id do card determinístico (grifo + frase): criar duas vezes ou em dois aparelhos não duplica.
- O grifo guarda `prepared` (ids criados) ou `dismissed`; sai da lista em qualquer caso.
- A IA passa a devolver `pronunciation` e `ipa` no pedido do grifo. Grifos antigos não os têm: botão "Buscar de novo" refaz o pedido. Vazio não impede criar card.
- Cards entram como novos no baralho do texto.
