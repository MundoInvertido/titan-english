# Titan English: plano do projeto

Data: 14/12/2026. Situação: **proposta para sua revisão**. Nada foi programado ainda.

## 1. Objetivo

Estudar inglês por **textos** e por **vídeos**. Ao grifar uma palavra ou expressão, ela vira card com frase, tradução, pronúncia e áudio, e entra na revisão espaçada. Tudo igual no computador e no celular.

Hoje isso é feito à mão no Obsidian (frase, `?`, tradução, áudio do Aloud). O site precisa dar **menos trabalho** que isso.

**Usuário:** inicialmente só você. A estrutura já separa os dados por conta, para abrir a outras pessoas depois.

### Fora da primeira versão
- Outros usuários, mentoria, compartilhamento.
- Aplicativo em loja (o site é instalável como PWA).
- Cópia automática do Context Reverso.
- Leitor de PDF, correção de pronúncia, modo "português para inglês".

### O que seria fracasso
- Criar um card dar mais trabalho que no Obsidian.
- Perder datas de revisão ou áudios na importação.
- Um aparelho apagar o que foi feito no outro.
- Surgir cobrança sem você ter decidido pagar.

## 2. Caminhos considerados

| Caminho | A favor | Contra | Decisão |
| --- | --- | --- | --- |
| **Site próprio, Firebase próprio** | Simples, cota separada, abre para outros depois | Parte do código do Study é copiada | **Recomendado** |
| Módulo dentro do Titan Study | Reaproveita tudo | Divide a cota (que já estourou em picos) e herda usuários e mentoria | Não |
| Continuar no Obsidian com plugins | Quase nada a construir | Não resolve vídeo nem o celular com um toque | Não |

## 3. Peças

| Parte | Escolha |
| --- | --- |
| Site | React + TypeScript + Vite, PWA (como o Titan Study) |
| Hospedagem | Firebase Hosting |
| Login | Google |
| Dados e sincronização | Cloud Firestore com cache no aparelho |
| IA e voz | Gemini (Flash Lite para texto e vídeo) pelo Firebase AI Logic, direto do site, com App Check |
| Vídeo | Player oficial do YouTube |
| Revisão | `ts-fsrs`, copiando `card-scheduler.mjs` do Titan Study |

Não há servidor próprio nem chave de IA no código. O plano é o gratuito (Spark).

## 4. Telas: três etapas

O estudo e os cards ficam separados, e a navegação mostra o caminho:

```
1 Estudar              →   2 Preparar (3)            →   3 Revisar (12)
Textos · Vídeos            expressões guardadas          cards do dia
ler, assistir, grifar      escolher frases, criar card   responder e ouvir
```

Ao lado das etapas ficam só **Biblioteca** (buscar, editar, lixeira) e **Ajustes** (voz, limites, importar, backup, sincronização). O site abre na etapa que tem trabalho: Revisar, se houver card do dia; senão, Estudar.

### 4.0 Visual: moderno e minimalista

| Item | Escolha |
| --- | --- |
| Cor | Branco `#FFFFFF`, tinta `#17201C`, texto secundário `#6B756F`, linha `#E6E9E7`. **Uma cor só de destaque: marca-texto `#FAC775`**, usada no grifo e na etapa atual. Tema escuro: fundo `#141816`, marca-texto `#7A6420` |
| Letra | **Literata** para o inglês que se lê e estuda; **Instrument Sans** para menus e botões |
| Layout | Uma coluna centralizada, no máximo 65 caracteres por linha, muito espaço em branco |
| Controles | Uma ação principal por tela; o resto discreto. Sem sombras, degradês ou cartões dentro de cartões |
| Movimento | Só em resposta a um toque; respeita "reduzir movimento" |

No celular, as três etapas viram a barra de baixo.

### 4.1 Do grifo ao card (textos e vídeos)

**Estudar:** selecione o trecho e toque em **Guardar**. No celular também dá para tocar na primeira e na última palavra, evitando o menu nativo do Android. A leitura não é interrompida.

**Preparar:** cada expressão guardada aparece com a frase original. O Gemini sugere tradução, pronúncia, IPA e 3 frases novas, tudo editável. Você marca quais frases viram card e toca em **Criar cards**, ou descarta. **Ver no Context Reverso** abre o site em outra aba; há um campo para colar frases de lá.

Nada entra na revisão sem passar por Preparar. Sem internet ou com a cota esgotada, a expressão espera ali e dá para preencher à mão. Guardar nunca depende da IA.

### 4.2 Textos
- O texto é limpo da sintaxe do Obsidian e dividido em parágrafos.
- Textos longos são gravados em partes (o limite do Firestore é 1 MB por registro).
- Depois de importado, o texto não é editado na primeira versão, para os grifos não saírem do lugar.
- O leitor lembra onde você parou e mostra os grifos.

### 4.3 Vídeos
- A frase falada fica destacada na legenda. Tocar numa frase leva o vídeo até ela.
- Botão **repetir frase** em laço.
- O card guarda o vídeo e o segundo, e o verso tem "ouvir no vídeo".
- A legenda vem de um destes três caminhos, nesta ordem:
  1. Gemini lê o link (vídeo público ou não listado; recurso em prévia no Google);
  2. você envia um arquivo `.srt` ou `.vtt`;
  3. você cola o texto de "Mostrar transcrição" do YouTube.
- Sem internet não há vídeo, mas os cards criados continuam disponíveis.

### 4.4 Revisão
- Frente: frase em inglês com a expressão em negrito e botão de áudio.
- Verso: tradução, pronúncia, IPA, notas e origem.
- Mesmas cinco respostas e o mesmo agendamento do Titan Cards.
- Modo **só ouvir**: a frente é apenas o áudio.
- No máximo um card **novo** da mesma expressão por dia, para as frases não se entregarem.

## 5. Dados

Tudo fica em `users/{você}/`:

| Coleção | Conteúdo |
| --- | --- |
| `captures` | expressão guardada, frase, origem (etapa Preparar) |
| `cards` | expressão, frase, tradução, pronúncia, IPA, notas, origem, áudio, agendamento, excluído |
| `audio` | o som comprimido de cada card, separado para só ser baixado quando usado |
| `texts` e `texts/{id}/parts` | título, posição de leitura, grifos, conteúdo |
| `videos` | link, título, legenda com tempos, posição, grifos |
| `reviews` | uma linha por resposta, nunca alterada |
| `settings` | voz e limites |

## 6. Sincronização

**No dia a dia**
- Tudo é gravado primeiro no aparelho. Sem internet, o Firestore guarda na fila e envia quando ela volta, inclusive depois de fechar o navegador.
- Mudanças chegam sozinhas aos outros aparelhos abertos.
- Um indicador mostra **Salvo neste aparelho** ou **Sincronizado**.

**Conflitos**
- Cada resposta vira um registro próprio em `reviews`, gravado junto com o agendamento do card. Nenhuma resposta é sobrescrita.
- Se dois aparelhos revisaram o mesmo card sem internet, vale o agendamento da resposta **mais recente pelo horário**. O site confere isso ao abrir e corrige o card.
- Revisar altera só o agendamento; editar altera só o texto. Assim uma coisa não desfaz a outra.
- Se os dois aparelhos editarem o mesmo campo, vale a última gravação que chegar.
- Excluir manda para a lixeira (marca de excluído), para um aparelho desatualizado não ressuscitar o card.

**Áudio sem internet**
Ao abrir, o site baixa os áudios dos cards dos próximos 3 dias.

**Proteções**
- Sair da conta com envios pendentes pede confirmação.
- **Baixar backup** gera um arquivo com cards, revisões, textos, legendas e áudios. O site lembra uma vez por mês. O plano gratuito não faz backup sozinho.

## 7. IA e voz

- **Pedido de texto:** envia a expressão e a frase de contexto e recebe campos fixos (tradução, pronúncia, IPA, 3 frases). Resposta fora do formato é descartada, e a expressão continua em Preparar.
- **Voz:** gerada uma vez, comprimida em MP3 no navegador e guardada com o card. Se não houver áudio, o site usa a voz do próprio navegador.
- **Cota:** se acabar, o site para de pedir, avisa e tenta depois. Não há repetição sem fim.
- **Privacidade:** no Gemini gratuito, o Google pode usar o que você envia para melhorar os produtos, com possível leitura humana. Não use textos pessoais ou sigilosos.
- **Acesso:** só o seu e-mail entra, e as regras do banco recusam outras contas. App Check barra chamadas de fora do site. Sem plano pago, o pior caso é a cota do dia acabar.

## 8. Importar o que você já tem

Na tela **Importar** você escolhe a pasta de notas e a pasta de áudios.

Conferido no seu material em 14/12/2026:

| Item | Quantidade |
| --- | --- |
| Separadores `?` (cards prováveis) | cerca de 328 |
| Com datas de revisão | 299 |
| Áudios citados | 332, todos encontrados, 12 MB |

- Uma **prévia** lista o que foi reconhecido e o que não foi, antes de gravar.
- Importar duas vezes não duplica.
- As datas são mantidas: a próxima revisão e o intervalo vêm do Obsidian; a "dificuldade" é estimada a partir da facilidade antiga. Os intervalos seguintes podem diferir um pouco dos que o Obsidian daria.
- Transcrições das notas entram como textos, e o link do YouTube de cada uma é guardado. Elas não têm os tempos das falas.
- Os arquivos do Obsidian são apenas lidos.

## 9. Custo e limites

| Recurso | Limite gratuito | Seu uso |
| --- | --- | --- |
| Banco: espaço | 1 GB | 12 MB de áudio hoje; dá para dezenas de milhares de cards |
| Banco: leituras por dia | 50 mil | cerca de 1 mil por abertura no pior caso |
| Banco: gravações por dia | 20 mil | poucas centenas num dia de estudo |
| Gemini texto e voz | cota por minuto e por dia, visível no AI Studio | **a medir na etapa 1** |
| App Check (reCAPTCHA) | cota mensal gratuita | muito abaixo |

Os números do Google mudam; serão conferidos no console ao criar o projeto.

## 10. Riscos

| Risco | O que fazer |
| --- | --- |
| Cota gratuita de voz pequena demais | Gerar em fila, usar a voz do navegador enquanto isso. Se não bastar, você decide sobre voz paga |
| Gemini não transcrever bem pelo link | Arquivo `.srt` ou texto colado |
| Vídeo longo estourar a resposta da IA | Pedir a legenda em trechos |
| Seleção de texto ruim no Android | Seleção por toque na primeira e última palavra |
| Importação errar algum card | Prévia antes de gravar e notas originais intactas |

## 11. Etapas

| Etapa | Entrega | Pronta quando |
| --- | --- | --- |
| 1. Teste das incertezas | Página de teste: frases, voz e legenda por link | Você ouvir a voz, conferir a legenda de um vídeo seu e soubermos as cotas |
| 2. Base, cards e sincronização | Login, visual, etapa Revisar, revisão, importação, backup | Os 299 agendamentos entrarem e uma revisão feita no celular sem internet aparecer no PC. **Status (15/12/2026): quase pronta.** Entraram 446 cards (297 com agendamento), no ar em Firebase Hosting e GitHub Pages; falta confirmar o teste sem internet e com duas abas. Visual do Titan Study (menus, dashboard, só cores novas) fica para uma passada própria. |
| 3. Textos | Leitor, grifo e etapa Preparar | Grifar no PC e no celular e preparar um card com áudio |
| 4. Vídeos | Player, legenda, card com minuto | Estudar um vídeo do John Piper do começo ao fim |
| Lessons (20/12/2026) | Trilha de lições (gramática por nível, phrasal verbs, verbos irregulares, referência) com exemplos do Tatoeba e exercícios; botão Gerar lição em Textos e Vídeos. Spec `2026-12-20-lessons-design.md` | Publicada em 20/12/2026: abrir lição, praticar, grifar, gerar lição de texto e de vídeo |

A etapa 1 pode mudar as escolhas das etapas 3 e 4.

**O que depende de você antes da etapa 1:** criar o projeto no Firebase (conta Google), ativar o login com Google, o AI Logic e o App Check. Eu passo o caminho tela por tela.

### Resultados da etapa 1 (14/12/2026)

| Teste | Resultado |
| --- | --- |
| Frases, `gemini-3.5-flash-lite` | Funcionou, 5 s, 293 tokens. O IPA veio com barras repetidas: limpar no site |
| Frases e legenda, `gemini-3.8-flash` | Erro 503 (prazo esgotado) nos dois pedidos |
| Voz, `gemini-3.8-flash-tts` | Funcionou, 4,5 s. MP3 de 18 KB por frase |
| Legenda por link, vídeo inteiro | Texto bom, **tempos sem sentido**, 341 mil tokens |
| Legenda por link, trecho de 2 min com recorte e tempos em MM:SS | 11 frases, 5 s, 11 mil tokens. **Falta conferir os tempos ouvindo o vídeo** |

Cotas do nível gratuito lidas no AI Studio (no projeto "Redes" da mesma conta; no `titan-english` não foram conferidas):

| Modelo | Por minuto | Por dia |
| --- | --- | --- |
| Flash Lite (texto e vídeo) | 15 pedidos | 500 |
| 3.8 Flash | 5 pedidos | 20 |
| Voz (cada modelo TTS) | 3 pedidos | **10** |

**Consequências:** o modelo padrão passa a ser o Flash Lite; a legenda é pedida em trechos curtos, com recorte; e a voz gratuita não cobre um dia de estudo com muitos cards novos. Caminho proposto, a decidir: voz do navegador por padrão e voz do Gemini para até 10 cards por dia, ou voz paga (estimativa de US$ 0,001 por frase, a confirmar; exige faturamento ativado).

**Decisão (15/12/2026):** ficar no plano gratuito. A voz do navegador é a padrão em todos os cards; o botão "Melhorar voz" gera o áudio do Gemini, até o limite de 10 por dia, e o app mostra quantos restam. O áudio gerado fica salvo no card e não é gerado de novo. Voz paga fica para depois, se o limite incomodar.

## 12. Testes

- Testes automáticos: agendamento, leitor de notas do Obsidian, leitor de legendas, correção de conflito de revisão.
- Regras do banco testadas no emulador: outra conta não lê nem grava.
- Ensaio real: PC e celular, sem internet, e restaurar um backup.

## 13. Decisões minhas, para você conferir

1. Projeto Firebase separado do Titan Study.
2. Cinco respostas, como no Titan Cards.
3. Cada frase é um card; a expressão agrupa as frases.
4. Frases geradas só viram card se você marcar.
5. Um card novo por expressão por dia.
6. Voz do Gemini, e não as chaves que estão no plugin Aloud.
7. Pasta do projeto: `D:\Sites_titan\Titan_english`.
8. Nome de exibição: Titan English.
9. O grifo só guarda; o card nasce na etapa Preparar (antes o plano salvava o card na hora).
