/**
 * Voz V1 nos sinais que só robô lê (JSON-LD): sem travessão nem meia-risca.
 *
 * O texto visível do site ainda tem travessões (dívida da §K-9, no
 * `PARKING.md`). O JSON-LD é derivado desse mesmo texto, então a troca
 * acontece aqui, na saída, e não na fonte: a tela segue igual ao que o
 * cliente aprovou e o schema sai limpo. A troca é só de pontuação
 * (pausa = vírgula; intervalo entre números = "a"), nunca de palavra.
 *
 * Quem prova: `scripts/seo-limites.mjs`, dentro do `npm run build`.
 */
export function semTravessao(s: string): string {
  return s
    .replace(/(\d)\s*[—–]\s*(\d)/g, '$1 a $2')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/,\s*([,.;:!?])/g, '$1')
    .replace(/^,\s*/, '');
}

/** Aplica `semTravessao` em toda string de um objeto (o grafo JSON-LD). */
export function vozV1<T>(dado: T): T {
  if (typeof dado === 'string') return semTravessao(dado) as T;
  if (Array.isArray(dado)) return dado.map(vozV1) as T;
  if (dado && typeof dado === 'object') {
    return Object.fromEntries(
      Object.entries(dado as Record<string, unknown>).map(([k, v]) => [k, vozV1(v)]),
    ) as T;
  }
  return dado;
}
