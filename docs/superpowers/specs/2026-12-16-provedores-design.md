# Titan English — provedores e tradução ao selecionar (design curto)

Data: 16/12/2026. Base: `2026-12-15-pesquisa-plugins-obsidian.md` e `2026-12-15-leitor-textos-design.md`.

## Decisões do usuário
- Chaves de API **sincronizadas pelo banco** (comodidade entre PC e celular), aceitando que ficam guardadas no Firestore.
- **Google Tradutor não oficial** como primeira camada grátis, aceitando que pode parar sem aviso.

## Objetivos
- Ao selecionar no leitor, ver a tradução na hora (sem grifar), com **cadeado** e **Copiar**.
- Ao grifar, um modelo de IA escolhido pelo usuário dá o sentido no contexto e os exemplos.
- Em Ajustes, escolher o provedor de IA e colar chave, URL base e modelo; botão **Testar**.

## Fora do escopo
Voz (plano próprio depois), DeepL (sem CORS), Anthropic (não confirmado), Edge TTS.

## Como funciona
- **Camada 1 (rápida):** Google (`translate.googleapis.com/translate_a/single`); se falhar, MyMemory (só até 500 bytes). Até 1000 caracteres por seleção, espera de 600 ms depois da seleção parar, cache em memória. Falha das duas mostra mensagem e não impede grifar.
- **Camada 2 (ao grifar):** `firebase` (Gemini pelo AI Logic, sem chave, padrão) ou um provedor compatível com `/chat/completions`: OpenAI, Gemini (chave própria), OpenRouter, DeepSeek, Groq ou endereço próprio. A tradução rápida é guardada no grifo (`quick`) e aparece mesmo se a IA falhar.
- **Dados:** `users/{uid}/settings/providers`: `{llm, configs: {[id]: {key, baseUrl, model}}, updatedAt}`.

## Segurança das chaves
- Protegidas pelas regras atuais (só o dono). Não entram no backup baixado, no repositório nem em mensagens de erro ou console.
- Cada provedor guarda a sua chave; a de um nunca é enviada a outro. Endereço próprio exige `https://` (ou `http://localhost`).
- A cópia local do Firestore (IndexedDB) guarda as chaves no aparelho. Botão **Apagar chaves**.
- Quem tiver acesso à sua conta Google lê as chaves. Recomendação na tela: usar chave com limite de gasto e revogá-la se perder o aparelho.

## Privacidade
O texto selecionado vai ao Google/MyMemory; o trecho grifado e a frase vão ao provedor de IA. Aviso na tela de provedores e no formulário de novo texto.

## Meus critérios
URL base fixa nos provedores prontos; Gemini por chave própria usa o endereço compatível com OpenAI, a confirmar no navegador durante a execução.
