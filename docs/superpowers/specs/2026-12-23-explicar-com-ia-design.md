# Explicar com IA na Revisão — desenho (aprovado em 23/12/2026)

**Para quê:** entender o sentido e o uso da expressão do card na hora em que a resposta aparece, sem sair da revisão. As dicas que já existem são só de pronúncia.

**O que faz**
- Depois de "Mostrar resposta", abaixo da tradução: botão **Explicar "expressão" com IA**. Card sem expressão: **Explicar a frase com IA**.
- O quadro **Explicação** traz, em português: Sentido nesta frase, Quando usar, Exemplos (2, com tradução) e Cuidado (só quando houver).
- Fica salvo no card (`explanation`) e abre na hora nas próximas revisões, também sem internet. **Refazer** pede outra; se falhar, a anterior fica.
- Vale na revisão normal e no estudo personalizado. Não toca em `srs`; no Só treinar a explicação também é salva.
- Usa a lista de provedores de Ajustes. Erro aparece junto do botão, que continua disponível.

**Fora:** tocar em outra palavra da frase para explicá-la; mostrar ou editar a explicação na Biblioteca.

**Approaches**
1. Salvar no card, em campo próprio (**escolhido pelo usuário**): grátis nas revisões seguintes e funciona offline.
2. Mostrar sem salvar: gasta IA a cada revisão.
3. Juntar a `notes`: mistura com pronúncia e deixa de fora os cards que já têm dicas.

**Decisões de construção (minhas):** campo estruturado `{meaning, usage, examples, caution}`; expressão = `card.expression` ou o primeiro `**trecho**` da frente; expressão igual à frase inteira conta como "a frase"; acima de 40 letras o botão diz "a expressão".
