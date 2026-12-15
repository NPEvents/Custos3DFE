// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Extras: custos (sacas, velas, cola…) associados a um produto. Ficam em snapshot no produto e na
 * linha da encomenda, por isso alterar ou eliminar o custo não muda registos antigos.
 */
export interface ProductExtra {
  costId: string;
  name: string;
  /** Quantidade usada por produto; pode ser uma fração (ex.: 0,05 de um tubo de cola). */
  quantity: number;
  /** Preço por unidade em cêntimos, com casas decimais (ex.: 100 sacas por 3,50 € = 3,5). */
  unitCostCents: number;
}

export interface OrderItemExtra extends ProductExtra {
  /** false = nesta encomenda o produto vai sem este extra. */
  included: boolean;
}

/**
 * Custo adicional de uma encomenda/venda (não por produto): ex.: embalagem, portes. Fica em
 * snapshot com o preço unitário do momento em que foi escolhido.
 */
export interface OrderCost {
  costId: string;
  name: string;
  /** Quantidade usada nesta encomenda (pode ser uma fração). */
  quantity: number;
  /** Preço por unidade em cêntimos, com casas decimais. */
  unitCostCents: number;
}

/** Soma exata dos custos adicionais, em cêntimos com casas decimais. */
export const orderCostsExactCents = (list: OrderCost[]) => round6(list.reduce((s, c) => s + c.quantity * c.unitCostCents, 0));

/** Soma dos custos adicionais arredondada ao cêntimo. */
export const orderCostsCents = (list: OrderCost[]) => Math.round(orderCostsExactCents(list));

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Preço por unidade em cêntimos (6 casas decimais). */
export const unitCostCents = (totalCents: number, quantity: number) => round6(totalCents / quantity);

/** Soma exata dos extras, em cêntimos com casas decimais. */
export const extrasExactCents = (extras: ProductExtra[]) => round6(extras.reduce((s, e) => s + e.quantity * e.unitCostCents, 0));

/** Soma dos extras arredondada ao cêntimo (o servidor e o ecrã usam a mesma conta). */
export const extrasCents = (extras: ProductExtra[]) => Math.round(extrasExactCents(extras));
