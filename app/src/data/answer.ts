import {doc, setDoc} from 'firebase/firestore';
import {cardsCol} from './cards';
import {acked} from './texts';
import type {Correction} from './llm';
import {buildAnswerCard} from '../domain/answer.mjs';

export interface AnswerCardInput {
  textId: string; title: string; deckId: string; question: string; answer: string;
  correction: Correction;
  /** Só nos vídeos. */
  video?: {id: string; t: number};
  /** Só nos livros. */
  chapter?: string; now: number;
}

/** Grava o card da resposta corrigida no baralho do vídeo ou do texto (id estável: não duplica). Devolve o id. */
export async function createAnswerCard(input: AnswerCardInput): Promise<string> {
  const card = buildAnswerCard(input) as {id: string};
  await acked(setDoc(doc(cardsCol(), card.id), card));
  return card.id;
}
