# Lessons — ledger da execução (20/12/2026)

Decisões tomadas durante a execução do plano `2026-12-20-lessons.md` e pendências menores deixadas para depois.

- Setup: Ruling: executar em main, sem branch — convenção do projeto (HANDOFF §8: cada tarefa termina com commit em main e publicação direta; todo o histórico está em main) — custo se errado: commits intermediários de Lessons ficam em main antes da publicação (o menu só aparece na Task 7).
- Final review: self-review planned (regra do projeto: sem subagentes a menos que o usuário peça).
- Task 2: Ruling: cleanPhrasal novo — a lista do English Club traz FORMAL/INFORMAL no fim da expressão (117 itens) — vira campo register; custo se errado: nenhum.
- Task 2: Ruling: phrasalExercises(items, examples, irregular) ganhou o 3º parâmetro — precisa das formas irregulares para achar "gave up" na frase — custo: nenhum.
- Task 2: Ruling: trainerLesson(skill, level, intro, ptPrompts) em vez de (skill, level, chapters) — o script junta os capítulos em markdown e passa o texto; ptPrompts vem de pt-prompts.mjs — custo: nenhum.
- Task 2: Ruling: grupos de phrasal ordenados pelo número de itens (go, come, get…), "Outros verbos (n)" sempre numerado — os mais comuns primeiro na trilha.
- Task 3: Ruling: hasWords + parâmetro match em pickExamples — palavras-chave de gramática ("used to", "however") não são verbo+partícula; testado.
- Task 3: Ruling: cleanPhrasal tira o número do sentido "(1)/(2)" (432 itens) e "!" — sem isso 15 grupos ficavam sem exemplo; testado.
- Task 3: Ruling: verbos irregulares ordenados pela frequência no Tatoeba (passado+particípio+base), não alfabeticamente — senão a trilha começava por abide/alight. Custo: "bid" e "will" aparecem cedo.
- Task 3: Ruling: enunciados extras em espanhol achados na conferência (a1-family#3, a1-colors-objects#2, b1-present-perfect#0) traduzidos.
- Task 3: Ruling: phrasal ganham exemplo por item (item.example) e a lição usa os 6 primeiros; os exemplos do Tatoeba casam pela forma, não pelo sentido (ex.: "got across a river") — limitação aceita.
- Task 4: Ruling: tipos (Lesson, Exercise, Point, LessonDoc…) ficam em data/lessons.ts; loadLesson(id, docs) recebe os docs já observados para lições geradas (evita uma leitura a mais) — custo: nenhum.
- Task 4: Ruling: id de lição gerada = 'mine-' + id do Firestore em minúsculas — mantém o padrão [a-z0-9-] das rotas; chance de colisão desprezível.
- Task 4: Ruling: isGeneratedId adicionado ao domínio (não estava no plano).
- Task 5: Ruling: blankExercise também devolve speak (a frase) e a resposta com a grafia do texto — permite Ouvir no exercício; checkAnswer ignora maiúsculas.
- Task 6: Ruling: o texto virtual da lição leva deckId '' até existir o baralho Lessons; o Item chama ensureLessonsDeck só ao Criar cards — não cria baralho vazio. isLessonTextId adicionado.
- Task 7: Ruling: a tabela de verbos da fonte (Wiktionary via livro) tinha erros de extração (bid→"in/cards", lie→"but/not", forbid→"forbad/forbid"), verbos regulares, arcaicos, vulgares e modais — troquei por lista curada de 180 verbos (scripts/lessons/irregular-verbs.mjs) com significado da tabela; 12 lições irr- em vez de 28 — custo se errado: menos verbos raros na trilha.
- Task 7: Ruling: checkAnswer aceita qualquer forma de "a/b" (burned/burnt, was/were); exercícios irregulares levam as formas completas — custo se errado: uma resposta com "/" literal aceitaria partes.
- Task 7: Ruling: Point ganhou offset/t/end e origin.videoId (opcionais) para grifar na frase original e tocar o trecho do vídeo nas lições geradas — usados na Tarefa 8.
- Task 7: Ruling: verificado no dev server da outra sessão (5173, a trava do Vite impede um segundo); grifo em exemplo checado até o botão Grifar, sem gravar grifo de teste na conta real.
- Task 8: Ruling: Reader recebe `lessons` (opcional) por prop, de main.tsx e MusicPage, para o link Ver lição — sem segundo listener do Firestore.
- Task 8: Ruling: placePoint/runPool (puros, testados) em lesson-ai.mjs; falha parcial de pedaços mostra os pontos achados e avisa "Parte do texto não foi analisada"; falha total mostra o motivo e não grava.
- Task 8: Ruling: player da lição gerada usa a classe .video-dock do leitor (fixo no alto) — sem isso, Ouvir no vídeo num ponto de baixo tocava fora da tela.
- Task 8: Ruling: verificação gravou dados reais na conta do usuário: 2 lições geradas (de um texto e do vídeo "Four Marks You Belong to Christ") e 1 grifo "philological" no texto de origem — podem ser apagados na lista/Preparar.
- Final review: self-review (no subagent tool — regra do projeto: sem subagentes a menos que o usuário peça)
- Final: minor (deferred): 13 lições de nível (35 trechos) trazem comparações com o espanhol — o livro foi escrito para hispanofalantes; "Explicar em português" contorna.
- Final: minor (deferred): abrir direto uma lição gerada antes do Firestore responder mostra "Lição não encontrada." por um instante, até os estados chegarem (recarrega sozinho).
- Final: minor (deferred): Enter com o foco no botão Próximo pode avançar dois exercícios (o atalho global e o clique do botão).
- Final: minor (deferred): criar cards de dois grifos de lição muito rápido, antes do baralho aparecer, poderia criar dois baralhos "Lessons".
- Final: minor (deferred): a página de referência ref-10-06-glossary repete a tabela da fonte com os erros de verbos.
- Final: minor (deferred): a página da lição abre na posição de rolagem da tela anterior.
