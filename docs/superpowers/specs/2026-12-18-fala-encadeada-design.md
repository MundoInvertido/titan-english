# Fala encadeada no Falar: desenho curto

Ainda não aprovado. Data: 18/12/2026.

## Para que serve
Em inglês, as palavras mudam de som quando se juntam: em "but to", o *t* de *but* some. Hoje, tocar numa palavra toca só a palavra solta, e isso ensina a falar palavra por palavra. A ideia é mostrar onde as palavras se juntam, explicar como soa e deixar ouvir o trecho inteiro. Tudo é feito por regras no próprio app, sem IA e sem custo.

## O que o usuário vê
1. **Linha "Junto"**, abaixo dos botões Ouvir e Falar, antes de falar (fica escondida no modo Só ouvir até a resposta aparecer). Ela lista os trechos da frase que se ligam, como `but‿to · pick‿it‿up`, e cada trecho é um botão que toca aquele pedaço.
2. **Ligação ‿ nas palavras da nota**, depois de falar, entre as palavras que se juntam.
3. **Painel da palavra.** Quando a palavra tocada se liga a uma vizinha, o painel ganha:
   - uma linha com o trecho e a regra, por exemplo: "**but‿to** · o *t* de *but* some: fale um *t* só, o de *to*";
   - o botão **Ouvir o trecho**, a 0,9×;
   - o botão **Trecho devagar**, a 0,75×. Mais lento que isso, a voz volta a separar as palavras e a ligação some.
4. **Nota sem castigo.** Se você falar "wanna", "gonna", "gotta" e afins, o app conta como "want to", "going to" e "got to".

## Regras (pela escrita, com aviso de que são aproximadas)
Duas palavras vizinhas, sem pontuação entre elas.

| Tipo | Quando | Explicação no painel |
| --- | --- | --- |
| Redução | want to, going to, got to, have to, has to, kind of, out of, give me, let me, a lot of | "Na fala rápida: **wanna**" (e as demais) |
| *d*/*t* + *you* | a palavra termina em *t*/*d* e a próxima é *you*, *your*, *you're* ou *yourself* | "*t* + *you* soa **tch** (*don't you* → *dôn-tchu*)"; com *d*, soa **dj** |
| Consoante igual | o último som consoante de uma palavra é igual ou do mesmo par que o primeiro da próxima: t/d, p/b, k/g/c duro, s/z, f/v, m, n, l | "o *t* de *but* some: fale um *t* só" |
| *t* entre vogais (inglês americano) | a palavra termina em vogal + *t* (ou *r* + *t*: *part*) e a próxima começa com som de vogal | "*t* entre vogais vira um *r* leve: *get it* → *gué-rit*" |
| Consoante liga na vogal | a palavra termina em som consoante e a próxima começa com som de vogal | "o *k* passa para a próxima: *pi-kit*" |
| *h* que cai | a palavra termina em consoante e a próxima é *him*, *her*, *his* ou *have* (sem ser a primeira da frase) | "o *h* de *him* quase some: *té-lim*" |

Detalhes das regras:
- **Ordem de prioridade:** a lista vai da regra mais forte para a mais fraca, e cada par de palavras recebe uma só (a primeira que valer).
- **Último som:** o *e* mudo final é ignorado (*make* termina em *k*). Grafias como *-ck* contam como *k* e *-ss* como *s*.
- **Primeiro som de vogal:** *a*, *e*, *i*, *o* e *u*, exceto *u* com som de "iu" (*use*, *university*, *usual*) e *one*/*once*, que começam com som de *w*. O *h* mudo de *hour*, *honest* e *honor* conta como vogal.
- **Trechos encadeados:** ligações seguidas formam um trecho só (*pick‿it‿up*), com no máximo quatro palavras.

## Como funciona
- **`domain/linking.mjs`** (puro, com testes): `findLinks(frase)` devolve `{start, end, kind, rule, note}` por par de palavras, com os índices das palavras da frase. `chunks(frase)` junta as ligações seguidas em trechos. As regras ficam numa tabela, para ser fácil acrescentar uma regra nova.
- **`normalizeWords`** ganha as reduções (`wanna` → `want to` etc.) antes da comparação.
- **Áudio do trecho:** é a voz do navegador falando as palavras juntas. O MP3 do card não dá para cortar, porque não temos o tempo de cada palavra.
- **Tela:** `Speak.tsx` monta a linha Junto, as ligações e o painel. As palavras e o ‿ usam os estilos que já existem.

## Fica de fora
- **Mudança de vogal na sílaba fraca** (*to* → "tâ", *and* → "n"): depende da tonicidade, que a escrita não mostra.
- **Inglês britânico:** o *t* entre vogais usa a regra americana, a mesma da voz en-US do app.
- **Casos raros:** a IA pode marcá-los depois, no Preparar, se as regras deixarem passar muita coisa.

## O que não pode acontecer
- Marcar ligação através de vírgula, ponto ou travessão.
- Mudar o agendamento do card ou o texto salvo no card.
- Fazer chamada de IA a mais.
