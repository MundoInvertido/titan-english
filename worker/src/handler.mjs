// Servidor da legenda: devolve as linhas da legenda em inglês de um vídeo do YouTube.
import {pickTrack, json3ToLines} from '../../app/src/domain/captions.mjs';

export const ORIGINS = ['https://titan-english-85164.web.app', 'https://titan-english-85164.firebaseapp.com',
  'https://mundoinvertido.github.io', 'http://localhost:5173'];

const MSG = {
  invalid: 'Link do YouTube inválido.',
  noEnglish: 'Este vídeo não tem legenda em inglês.',
  failed: 'O YouTube não entregou a legenda agora. Tente de novo ou cole a transcrição.',
};

class NoEnglish extends Error {}

const ANDROID = {clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 34, hl: 'en'};

/** Pedido direto ao YouTube (cliente Android), como no teste de 18/12. */
async function direct(id, fetch) {
  const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {'content-type': 'application/json', 'user-agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)'},
    body: JSON.stringify({context: {client: ANDROID}, videoId: id}),
  });
  const j = await r.json();
  const tracks = j.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const track = pickTrack(tracks);
  if (!track) {
    if (tracks.length) throw new NoEnglish();
    throw new Error(`sem faixas (${j.playabilityStatus?.status || r.status} ${j.playabilityStatus?.reason || ''})`.trim());
  }
  const c = await fetch(track.baseUrl.replace(/&fmt=[^&]*/, '') + '&fmt=json3');
  const lines = json3ToLines(await c.json());
  if (!lines.length) throw new Error('legenda vazia');
  return {title: j.videoDetails?.title || '', lang: track.lang, kind: track.kind, lines};
}

const decode = s => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Reserva: a biblioteca youtube-transcript (offset em ms). */
async function viaLibrary(id, library) {
  const items = await library(id);
  const lines = items.map(x => ({start: (x.offset || 0) / 1000, text: decode(String(x.text)).replace(/\s+/g, ' ').trim()})).filter(x => x.text);
  if (!lines.length) throw new Error('legenda vazia');
  return {title: '', lang: 'en', kind: 'unknown', lines};
}

/**
 * O YouTube recusa parte dos pedidos vindos da Cloudflare ("not a bot"), mas não todos:
 * cada rodada tenta o pedido direto e a biblioteca; até `tries` rodadas (6 × até 5 subpedidos, dentro do limite de 50).
 */
export async function handle(req, {fetch, library, tries = 6, pause = 700}) {
  const origin = req.headers.get('Origin');
  if (!ORIGINS.includes(origin)) return new Response('Proibido', {status: 403});
  const cors = {'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, OPTIONS', vary: 'Origin'};
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  const reply = (body, status = 200) => Response.json(body, {status, headers: cors});
  const id = new URL(req.url).searchParams.get('v') || '';
  if (!/^[\w-]{11}$/.test(id)) return reply({error: MSG.invalid}, 400);
  const why = [];
  for (let round = 1; round <= tries; round++) {
    if (round > 1 && pause) await new Promise(r => setTimeout(r, pause));
    try {
      return reply({videoId: id, ...(await direct(id, fetch))});
    } catch (e) {
      if (e instanceof NoEnglish) return reply({error: MSG.noEnglish}, 404);
      why[0] = `direto: ${String(e?.message ?? e)}`;
    }
    try {
      return reply({videoId: id, ...(await viaLibrary(id, library))});
    } catch (e) {
      why[1] = `biblioteca: ${String(e?.message ?? e)}`;
    }
  }
  return reply({error: MSG.failed, detail: `${tries} tentativas; ${why.join(' | ')}`.slice(0, 300)}, 502);
}
