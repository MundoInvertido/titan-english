# Pesquisa: plugins do Obsidian de tradução e voz (15/12/2026)

Pedido do usuário: ver como funcionam os plugins que ele já usa e o que aplicar no Titan English. Fontes: dois vídeos de tela do usuário e o código público dos quatro repositórios (lido como dados).

## O que os vídeos mostram
1. **Quick Translate** (menu de clique direito → "Translate selection into Portuguese"): abre uma janela "Translation · From English · Google Translate", com seletor de idioma de destino, o resultado e os botões **Copy**, **Insert below**, **Replace selection**.
2. **Select to Translate** (painel lateral): ao selecionar um trecho, a tradução aparece sozinha no painel da direita ("Translating…", depois o texto). Topo do painel: seletor de serviço (aparece "OpenAI-compatible LLM"), idioma de destino e um **cadeado** que congela a tradução atual.

## Os quatro plugins
| Plugin | Licença | O que faz | Como acessa os serviços |
| --- | --- | --- | --- |
| Select to Translate (`junweihu0`) | MIT | Traduz a seleção sozinho, painel lateral, cache por serviço, junta quebras de linha de PDF, cadeado, testador de conexão. Serviços: Google Cloud, DeepL, Microsoft, Baidu, Youdao, Alibaba, DeepSeek e qualquer LLM compatível com OpenAI (URL base + chave + modelo). Cada serviço declara seus campos de configuração e uma função `validate` | `requestUrl` do Obsidian (ignora CORS) |
| Quick Translate (`perezamadorluisenrique-gif`) | MIT | Traduz seleção ou nota inteira, sem conta. Serviços: Google Translate (endereço **não oficial**, padrão), DeepL (chave), MyMemory (grátis, limite diário). Se o serviço falha, tenta MyMemory. Preserva links, código e front matter | `requestUrl` |
| Aloud TTS (`adrianlyjak`, v0.15.1) | MIT | Fala o texto frase a frase com a frase ativa destacada, velocidades, cache de áudio, exportar/embutir áudio. Voz: OpenAI, Gemini, ElevenLabs, Azure, Hume, Fish, MiniMax, AWS Polly e qualquer servidor com `/v1/audio/speech`. Tem um pacote `open-tts` separado, sem Obsidian, com cache em IndexedDB e saída de áudio pela Web Audio | chamadas HTTP diretas com chave do usuário |
| Edge TTS (`travisvn`) | **AGPL-3.0** | Voz gratuita de boa qualidade usando o serviço "Read Aloud" do Microsoft Edge pela biblioteca `edge-tts-universal` | Atalho **não oficial**; o próprio README avisa que a Microsoft deixou de aceitá-lo de forma estável desde 17/12/2025 |

## O que muda para um site (e não para um plugin)
Os plugins chamam os serviços pelo `requestUrl` do Obsidian, que **ignora as regras de segurança do navegador (CORS)**. Um site não tem esse privilégio. Teste feito em 15/12/2026 com origem `https://mundoinvertido.github.io`:

| Serviço | Aceita chamada direta do site? |
| --- | --- |
| Google Translate não oficial (`translate.googleapis.com/translate_a/single`) | Sim (`*`), mas é não oficial |
| MyMemory | Sim (`*`) |
| OpenAI (`/v1/chat/completions`) | Sim |
| Google Cloud Translation v2 | Sim |
| Gemini API (`generativelanguage.googleapis.com`, chave própria) | Sim |
| DeepSeek | Sim |
| OpenRouter | Sim (`*`) |
| Groq | Sim (`*`) |
| DeepL | **Não** (precisaria de um servidor intermediário) |
| Anthropic | Não confirmado (exige cabeçalho especial) |

## O que aplicar ao Titan English
1. **Provedores com campos próprios** (ideia do Select to Translate): tela "Provedores" em Ajustes; cada provedor declara os campos (chave, URL base, modelo) e um botão "Testar conexão".
2. **Tradução instantânea ao selecionar** (vídeo 2): painel com a tradução da seleção, cache, cadeado e **Copiar**; serve para frases inteiras (entender) e para expressões (grifar).
3. **Tradução em duas camadas:** primeiro um serviço rápido e grátis (Google não oficial, com MyMemory de reserva), depois, ao **Grifar**, um LLM (Gemini pelo Firebase, ou chave do usuário em OpenAI/OpenRouter/DeepSeek/Groq/Gemini) gera o sentido no contexto e os exemplos.
4. **Ações da janela** (vídeo 1): **Copiar** e **Usar no card** (em vez de "Replace/Insert").
5. **Voz** (Aloud TTS): "Ouvir" parágrafo ou frase no leitor, com a frase tocando destacada, velocidade e cache local em IndexedDB; provedores: voz do navegador (padrão, grátis), Gemini (voz) e qualquer servidor compatível com OpenAI (`/v1/audio/speech`). Para virar áudio de card, o som precisa ser comprimido em MP3 no navegador antes de ir para o banco.
6. **Juntar quebras de linha** quebradas (PDF) ao colar texto: pequena melhoria em `cleanText`.

## O que não aplicar
- **Edge TTS:** serviço não oficial e instável, e licença AGPL (copiar o código obrigaria a abrir o site inteiro sob AGPL).
- **DeepL, Baidu, Youdao, Alibaba, Microsoft:** DeepL não funciona do navegador; os demais não fazem sentido para o uso.
- **Tradução de nota inteira com proteção de Markdown, Replace/Insert no editor:** específicos do editor do Obsidian.

## Decisões em aberto (do usuário)
- Onde guardar as chaves: só neste aparelho (mais seguro) ou sincronizadas pelo banco (comodidade no celular).
- Aceitar o Google Tradutor não oficial como primeira camada gratuita, sabendo que pode parar sem aviso.
- Ordem: construir os provedores antes de publicar o leitor.

## Cuidados
- Código dos plugins MIT pode inspirar e ser adaptado com crédito; o do Edge TTS (AGPL) não deve ser copiado.
- Chaves nunca vão para o repositório nem para logs; texto enviado a terceiros sai do aparelho (aviso de privacidade por provedor).
