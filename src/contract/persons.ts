// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Repartição de um valor por pessoas com pesos (partes). Ex.: eletricidade dividida em
 * 2 partes para o Nelson e 1 para o Pedro → o Nelson paga 2/3 e o Pedro 1/3.
 */

export interface WeightedShare {
  personId: string;
  /** Peso (partes) — inteiro ≥ 1. Também se guarda o custo em cêntimos calculado. */
  amountCents: number;
  /** Número de partes desta pessoa (por omissão 1). */
  parts?: number;
}

/** Soma das partes de uma lista de pesos. */
export const totalParts = (shares: Array<{ parts?: number }>): number => shares.reduce((s, x) => s + Math.max(1, Math.trunc(x.parts ?? 1)), 0);

/**
 * Divide `totalCents` por pesos inteiros (partes): cada pessoa recebe floor(total × peso / soma) e os
 * cêntimos que sobram vão, um a um, pelas pessoas por ordem (a primeira fica com o resto).
 * A soma é sempre exatamente `totalCents` (total = 0 → todos 0).
 */
export function splitByWeights(totalCents: number, shares: Array<{ personId: string; parts?: number }>): Array<{ personId: string; amountCents: number; parts: number }> {
  const list = normalizeWeights(shares);
  if (list.length === 0 || totalCents <= 0) return list.map((s) => ({ ...s, amountCents: 0 }));
  const totalParts = list.reduce((sum, s) => sum + s.parts, 0);
  const base = list.map((s) => Math.floor((totalCents * s.parts) / totalParts));
  let rest = totalCents - base.reduce((sum, n) => sum + n, 0);
  for (let i = 0; rest > 0; i = (i + 1) % list.length, rest--) base[i]! += 1;
  return list.map((s, i) => ({ ...s, amountCents: base[i]! }));
}

/** Lista de pesos normalizada (pessoa + partes ≥ 1, sem repetidos: se uma pessoa aparecer duas vezes, os pesos somam). */
export function normalizeWeights(shares: Array<{ personId: string; parts?: number; amountCents?: number }>): Array<{ personId: string; parts: number }> {
  const byId = new Map<string, number>();
  for (const s of shares) {
    const parts = Math.max(1, Math.trunc(s.parts ?? s.amountCents ?? 1));
    byId.set(s.personId, (byId.get(s.personId) ?? 0) + parts);
  }
  return [...byId.entries()].map(([personId, parts]) => ({ personId, parts }));
}

/** Peso (partes) de cada pessoa no conjunto de splits guardados (default 1). */
export const partsOf = (share: { parts?: number } | null | undefined): number => Math.max(1, Math.trunc(share?.parts ?? 1));

/** Normaliza uma lista de splits com pesos para o formato guardado (amountCents = partes). */
export const asPartsList = (shares: Array<{ personId: string; amountCents: number }>): Array<{ personId: string; amountCents: number }> =>
  shares.map((s) => ({ personId: s.personId, amountCents: partsOf({ parts: s.amountCents }) }));
