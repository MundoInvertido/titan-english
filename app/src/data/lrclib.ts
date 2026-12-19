import {rankResults} from '../domain/lyrics.mjs';

/** Resultado da busca do LRCLIB (letras com ou sem tempos). */
export interface LrclibItem {
  id: number; trackName: string; artistName: string; duration: number;
  plainLyrics: string | null; syncedLyrics: string | null;
}

/**
 * Busca letras no LRCLIB (grátis, sem chave, chamado direto do navegador); com tempo primeiro e, com a duração do
 * vídeo, a mais próxima primeiro; no máximo 20.
 */
export async function searchLyrics(q: string, videoDuration: number | null = null): Promise<LrclibItem[]> {
  const query = q.replace(/\s+/g, ' ').trim();
  if (!query) return [];
  let r: Response;
  try {
    r = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
  } catch {
    throw new Error('Não consegui falar com o LRCLIB. Tente de novo ou cole a letra.');
  }
  if (!r.ok) throw new Error('Não consegui falar com o LRCLIB. Tente de novo ou cole a letra.');
  const list = await r.json().catch(() => []) as LrclibItem[];
  return (rankResults(Array.isArray(list) ? list : [], videoDuration) as LrclibItem[]).slice(0, 20);
}
