// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Filamentos de um produto e bobinas usadas nas encomendas.
 *
 *  - O produto só indica quantos filamentos usa e as gramas de cada um. O custo do material é uma
 *    estimativa com o filamento por omissão (DEFAULT_FILAMENT).
 *  - Na encomenda escolhe-se, para cada filamento, a bobina (ou bobinas, se uma não chegar). É aí que
 *    o stock é gasto e que o custo real é calculado, com o preço de cada bobina.
 */
import { Decimal } from './formulas.js';

/** Filamento usado na estimativa dos produtos (o real só se sabe na encomenda). */
export const DEFAULT_FILAMENT = { name: 'Filamento default', pricePerKgCents: 1600, efficiencyFactor: 1.1 } as const;

/** Um filamento do produto: gramas por unidade. */
export interface ProductFilament {
  grams: number;
}

/** Uma bobina usada num filamento da linha (snapshot do preço no momento da encomenda). */
/** Tamanho do modelo impresso, em milímetros (cada medida é opcional). */
export interface ProductDimensions {
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
}

export interface OrderItemSpoolUse {
  spoolId: string;
  name: string;
  colorHex: string | null;
  /** Gramas tiradas desta bobina para a linha toda (todas as unidades). */
  grams: number;
  pricePerKgCents: number;
  efficiencyFactor: number;
}

/** Um filamento da linha da encomenda. */
export interface OrderItemFilament {
  /** Gramas por unidade (snapshot do produto). */
  grams: number;
  spools: OrderItemSpoolUse[];
}

/** Cor de um filamento de um produto em stock (a da bobina usada). */
export interface StockColor {
  name: string;
  colorHex: string | null;
}

/** Cores de uma linha: a da (primeira) bobina de cada filamento, pela ordem dos filamentos. */
export const stockColorsOf = (filaments: Array<{ spools: Array<{ name: string; colorHex: string | null }> }> | null): StockColor[] =>
  (filaments ?? []).map((f) => ({ name: f.spools[0]?.name ?? '', colorHex: f.spools[0]?.colorHex ?? null }));

/**
 * Chave das cores (mesmo produto + mesma chave = a mesma entrada de stock). Usa a cor da bobina; sem
 * cor, o nome. Tem de coincidir com a expressão SQL da migração 0010.
 */
export const colorKeyOf = (colors: StockColor[]): string =>
  colors.map((c) => (c.colorHex ? c.colorHex.toLowerCase() : c.name.trim().toLowerCase())).join('|');

/** Gramas totais de uma lista de filamentos (sem erros de vírgula flutuante). */
export const totalGrams = (filaments: Array<{ grams: number }>): number =>
  filaments.reduce((s, f) => s.plus(f.grams), new Decimal(0)).toDecimalPlaces(2).toNumber();

/** Gramas necessárias de um filamento para `quantity` unidades. */
export const neededGrams = (gramsPerUnit: number, quantity: number): number => new Decimal(gramsPerUnit).mul(quantity).toDecimalPlaces(2).toNumber();

/** Custo exato do filamento gasto das bobinas, em cêntimos com casas decimais. */
export function spoolsMaterialExactCents(uses: Array<{ grams: number; pricePerKgCents: number; efficiencyFactor: number | string }>): number {
  return uses
    .reduce((s, u) => s.plus(new Decimal(u.grams).div(1000).mul(u.pricePerKgCents).mul(u.efficiencyFactor)), new Decimal(0))
    .toDecimalPlaces(6)
    .toNumber();
}

/**
 * Custo unitário real de uma linha: custo do produto sem o material estimado (`baseUnitCostCents`),
 * menos os extras que não vão, mais o material real das bobinas a dividir pelas unidades.
 */
export function realUnitCostCents(baseUnitCostCents: number, excludedExtrasCents: number, filaments: OrderItemFilament[], quantity: number): number {
  const material = spoolsMaterialExactCents(filaments.flatMap((f) => f.spools));
  return baseUnitCostCents - excludedExtrasCents + Math.round(material / quantity);
}

/**
 * Distribui as gramas pelas bobinas escolhidas, por ordem: cada uma dá o que tem e a última o que
 * falta. `available` devolve o que ainda há em cada bobina (já descontado o que outras linhas usam).
 * Devolve as gramas de cada bobina e o que fica a faltar (0 = chega).
 */
export function allocateGrams(needed: number, spoolIds: string[], available: (spoolId: string) => number): { grams: number[]; missing: number } {
  let left = new Decimal(needed);
  const grams = spoolIds.map((id, i) => {
    const last = i === spoolIds.length - 1;
    const take = last ? left : Decimal.min(left, Decimal.max(0, available(id)));
    left = left.minus(take);
    return take.toDecimalPlaces(2).toNumber();
  });
  // Na última bobina fica o resto; falta o que ela não tem
  const lastId = spoolIds[spoolIds.length - 1];
  const lastGrams = grams[grams.length - 1] ?? 0;
  const missing = spoolIds.length === 0 ? needed : Math.max(0, new Decimal(lastGrams).minus(Math.max(0, available(lastId!))).toDecimalPlaces(2).toNumber());
  return { grams, missing };
}
