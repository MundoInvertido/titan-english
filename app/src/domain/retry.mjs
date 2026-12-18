/**
 * Chama `fn` até dar certo, no máximo `times` vezes. Um erro final (isFinal) para na hora.
 * `onRetry(n)` avisa antes da tentativa n (2, 3, …). Devolve o valor ou lança o último erro.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {{times: number, isFinal?: (e: unknown) => boolean, onRetry?: (n: number) => void}} options
 * @returns {Promise<T>}
 */
export async function retry(fn, {times, isFinal = () => false, onRetry = () => {}}) {
  let last;
  for (let n = 1; n <= times; n++) {
    if (n > 1) onRetry(n);
    try {
      return await fn();
    } catch (e) {
      if (isFinal(e)) throw e;
      last = e;
    }
  }
  throw last;
}
