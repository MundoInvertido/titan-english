// Tema do English Trainer → capítulos do livro English From Zero to Fluent (nomes de arquivo sem .mdx).
// Temas de vocabulário e de leitura ficam sem capítulo (a lição é só o exercício).
export const TRAINER_TO_CHAPTERS = {
  'a1-greetings': ['01-04-pronouns'],
  'a1-numbers': [],
  'a1-family': ['01-07-plurals-and-countability'],
  'a1-reading': [],
  'a1-colors-objects': ['01-03-articles'],
  'a1-days-time': ['01-06-prepositions-time'],
  'a2-daily-routine': ['02-01-the-present'],
  'a2-past-simple': ['02-02-the-past'],
  'a2-shopping': ['01-08-there-and-it'],
  'a2-reading': [],
  'a2-prepositions': ['01-05-prepositions'],
  'a2-directions': ['05-05-questions'],
  'b1-present-perfect': ['02-04-the-perfect'],
  'b1-future-plans': ['02-03-the-future'],
  'b1-comparatives': ['04-03-adjectives'],
  'b1-reading': [],
  'b1-obligation': ['02-07-modals'],
  'b1-first-second-conditional': ['02-08-conditionals'],
  'b2-modals-deduction': [],
  'b2-passive-voice': ['02-05-the-passive'],
  'b2-reported-speech': ['02-09-clauses'],
  'b2-reading': [],
  'b2-relative-clauses': ['05-02-relative-clauses'],
  'b2-used-to-would': [],
  'c1-mixed-conditionals': [],
  'c1-phrasal-verbs': ['03-03-phrasal-verbs', '06-01-collocation'],
  'c1-cohesion': ['05-01-connectors', '08-03-cohesion'],
  'c1-reading': [],
  'c1-causative': [],
  'c1-nominalization': ['04-05-word-formation', '06-04-formality-and-register'],
  'c2-inversion-emphasis': ['05-04-inversion-and-negation'],
  'c2-nuanced-idioms': [],
  'c2-academic-discourse': ['08-04-hedging'],
  'c2-reading': [],
  'c2-cleft-sentences': ['05-03-cleft-and-ellipsis'],
  'c2-hypothetical-distance': []
};

// Formas procuradas no Tatoeba para os exemplos de cada tema (frases curtas que mostram a estrutura).
export const KEYWORDS = {
  'a1-greetings': ['nice to meet you', 'my name is', "what's your name", 'how are you'],
  'a1-numbers': ['how old are you', 'years old'],
  'a1-family': ['my mother', 'my brother', 'my sister', 'my father'],
  'a1-colors-objects': ['is red', 'is blue', 'a red', 'a blue'],
  'a1-days-time': ['on monday', 'on sunday', "o'clock", 'at night'],
  'a2-daily-routine': ['i get up', 'every morning', 'i usually', 'i always'],
  'a2-past-simple': ['yesterday', 'last night', 'last week', 'did you'],
  'a2-shopping': ['how much is', 'how much does', 'there is a', 'there are'],
  'a2-prepositions': ['on the table', 'under the', 'next to', 'in front of'],
  'a2-directions': ['how do i get to', 'turn left', 'turn right', 'where is the'],
  'b1-present-perfect': ['have you ever', 'have been', 'has been', 'have never', 'have already'],
  'b1-future-plans': ['going to', "i'll", 'will be'],
  'b1-comparatives': ['bigger than', 'better than', 'more expensive', 'the best', 'the most'],
  'b1-obligation': ['have to', 'has to', 'must', "don't have to", 'should'],
  'b1-first-second-conditional': ['if it rains', 'if i were', 'if i had', 'if you'],
  'b2-modals-deduction': ['must be', "can't be", 'might be', 'must have'],
  'b2-passive-voice': ['was built', 'was written', 'is made', 'were killed', 'been stolen'],
  'b2-reported-speech': ['said that', 'told me that', 'asked me', 'told him'],
  'b2-relative-clauses': ['who lives', 'which is', 'the man who', 'whose'],
  'b2-used-to-would': ['used to'],
  'c1-mixed-conditionals': ['would have', 'if i had known', 'had i known'],
  'c1-phrasal-verbs': ['gave up', 'look after', 'find out', 'turn down', 'put off'],
  'c1-cohesion': ['however', 'nevertheless', 'moreover', 'therefore'],
  'c1-causative': ['had my', 'get my', 'have my', 'had his'],
  'c1-nominalization': ['the decision', 'the development', 'the introduction'],
  'c2-inversion-emphasis': ['never have i', 'not only', 'hardly had', 'no sooner'],
  'c2-nuanced-idioms': ['piece of cake', 'break the ice', 'under the weather', 'once in a blue moon'],
  'c2-academic-discourse': ['it seems that', 'it appears that', 'arguably', 'tend to'],
  'c2-cleft-sentences': ['what i need is', 'it was tom who', 'what i want is', 'it is not'],
  'c2-hypothetical-distance': ["it's time", 'i wish i', 'if only', 'would rather']
};

// Partes do livro que entram na trilha Referência (capítulos sem tema do trainer).
export const REFERENCE_PARTS = {
  '01': 'Básico', '02': 'Tempos e modos', '03': 'Verbos', '04': 'Palavras',
  '05': 'Frases', '06': 'Vocabulário', '07': 'Leitura e escuta', '08': 'Escrita', '10': 'Tabelas e erros'
};
// Capítulos que não viram lição: a tabela de verbos vira a trilha Verbos irregulares; o capítulo 03-07 só explica essa tabela.
export const SKIP_CHAPTERS = ['10-01-verb-table'];
