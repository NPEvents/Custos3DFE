// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Módulo de cálculo — fórmulas da folha `Preço` do ficheiro 3D-Printers.xlsx.
 *
 * Política de precisão e arredondamento (única para toda a aplicação):
 *  - Todos os cálculos usam decimal.js com 40 dígitos significativos.
 *  - Os valores intermédios NUNCA são arredondados.
 *  - Cada valor monetário é arredondado a cêntimos apenas no fim, com
 *    ROUND_HALF_UP (meio cêntimo arredonda para cima, como o ROUND do Excel
 *    para valores positivos). Ver `toCents`.
 *  - Os componentes (material, máquina, mão de obra) e o total são
 *    arredondados de forma independente a partir dos valores exatos; por isso
 *    a soma dos componentes arredondados pode diferir 1 cêntimo do total.
 */
import DecimalBase from 'decimal.js';

export const Decimal = DecimalBase.clone({ precision: 40, rounding: DecimalBase.ROUND_HALF_UP });
export type Decimal = InstanceType<typeof Decimal>;
export type DecimalInput = string | number | Decimal;

/** Horas de um ano (365 × 24), tal como na fórmula P17 do Excel. */
export const HOURS_PER_YEAR = 8760;

export class CalculationError extends Error {
  constructor(
    message: string,
    public readonly field?: string,
  ) {
    super(message);
    this.name = 'CalculationError';
  }
}

const d = (v: DecimalInput): Decimal => new Decimal(v);

/** Converte cêntimos inteiros em euros (Decimal exato). */
export function centsToEuros(cents: number): Decimal {
  return d(cents).div(100);
}

/** Arredonda um valor em euros para cêntimos inteiros (ROUND_HALF_UP). */
export function toCents(euros: DecimalInput): number {
  return d(euros).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

// ---------------------------------------------------------------------------
// Custo da máquina por hora (célula P17)
// ---------------------------------------------------------------------------

export interface PrinterCostParams {
  /** Preço da impressora (€) */
  purchasePrice: DecimalInput;
  /** Custo extra inicial (€) */
  initialExtraCost: DecimalInput;
  /** Vida útil (anos) */
  lifespanYears: DecimalInput;
  /** Uptime como proporção decimal (15% = 0,15) */
  uptimeRatio: DecimalInput;
  /** Manutenção (€/ano) */
  annualMaintenance: DecimalInput;
  /** Potência (W) */
  powerWatts: DecimalInput;
  /** Eletricidade (€/kWh) */
  electricityPricePerKwh: DecimalInput;
  /** Fator buffer (paragens) */
  bufferFactor: DecimalInput;
}

export function validatePrinterCostParams(p: PrinterCostParams): void {
  if (d(p.lifespanYears).lte(0)) throw new CalculationError('A vida útil tem de ser maior que zero.', 'lifespanYears');
  const uptime = d(p.uptimeRatio);
  if (uptime.lte(0) || uptime.gt(1)) throw new CalculationError('O uptime tem de ser superior a 0% e no máximo 100%.', 'uptimePercent');
  if (d(p.powerWatts).lt(0)) throw new CalculationError('A potência não pode ser negativa.', 'powerWatts');
  if (d(p.purchasePrice).lt(0)) throw new CalculationError('O preço da impressora não pode ser negativo.', 'purchasePrice');
  if (d(p.initialExtraCost).lt(0)) throw new CalculationError('O custo extra inicial não pode ser negativo.', 'initialExtraCost');
  if (d(p.annualMaintenance).lt(0)) throw new CalculationError('A manutenção não pode ser negativa.', 'annualMaintenance');
  if (d(p.electricityPricePerKwh).lt(0)) throw new CalculationError('O preço da eletricidade não pode ser negativo.', 'electricityPricePerKwh');
  if (d(p.bufferFactor).lte(0)) throw new CalculationError('O fator buffer tem de ser positivo.', 'bufferFactor');
}

/**
 * CustoMáquinaHora =
 *  ( (PreçoImpressora + CustoExtraInicial) / (VidaÚtilAnos × 8760 × Uptime)
 *    + ManutençãoAnual / (8760 × Uptime)
 *    + (PotênciaW / 1000) × PreçoEletricidadeKWh
 *  ) × FatorBuffer
 */
export function machineCostPerHour(p: PrinterCostParams): Decimal {
  validatePrinterCostParams(p);
  const uptime = d(p.uptimeRatio);
  const productiveHoursPerYear = d(HOURS_PER_YEAR).mul(uptime);
  const depreciation = d(p.purchasePrice).plus(p.initialExtraCost).div(d(p.lifespanYears).mul(productiveHoursPerYear));
  const maintenance = d(p.annualMaintenance).div(productiveHoursPerYear);
  const energy = d(p.powerWatts).div(1000).mul(p.electricityPricePerKwh);
  return depreciation.plus(maintenance).plus(energy).mul(p.bufferFactor);
}

// ---------------------------------------------------------------------------
// Cálculo de um produto (colunas G a M)
// ---------------------------------------------------------------------------

export interface ProductCalcInput {
  /** Gramas de filamento consumidas (coluna B) */
  filamentGrams: DecimalInput;
  /** Preço do filamento (€/kg) */
  filamentPricePerKg: DecimalInput;
  /** Fator de eficiência/desperdício (multiplicador, ex. 1,1) */
  efficiencyFactor: DecimalInput;
  /** Duração total da impressão em minutos (horas × 60 + minutos) */
  printDurationMinutes: number;
  /** Custo da máquina por hora (€/h), sem arredondamento */
  machineCostPerHour: DecimalInput;
  /** Minutos de mão de obra (coluna F) */
  laborMinutes: number;
  /** Mão de obra (€/h) */
  laborHourlyRate: DecimalInput;
  /** Custo adicional (€) (coluna E) */
  additionalCost: DecimalInput;
  /** Extras: custos associados ao produto (€) */
  extrasCost?: DecimalInput;
  /** Margem como proporção do preço de venda (10% = 0,10) */
  saleMarginRate: DecimalInput;
  /** IVA como proporção (23% = 0,23) */
  vatRate: DecimalInput;
  /** Preço de venda praticado (€), se existir */
  actualSalePrice: DecimalInput | null;
}

export interface ProductCalcResult {
  durationHours: Decimal;
  materialCost: Decimal;
  machineCost: Decimal;
  laborCost: Decimal;
  additionalCost: Decimal;
  extrasCost: Decimal;
  totalCost: Decimal;
  suggestedSaleWithoutVat: Decimal;
  suggestedSaleWithVat: Decimal;
  /** null quando não há preço de venda praticado ou a duração é zero */
  valuePerPrintHour: Decimal | null;
}

export function validateProductCalcInput(i: ProductCalcInput): void {
  if (d(i.filamentGrams).lt(0)) throw new CalculationError('O peso de filamento não pode ser negativo.', 'filamentGrams');
  if (d(i.filamentPricePerKg).lt(0)) throw new CalculationError('O preço do filamento não pode ser negativo.', 'filamentPricePerKg');
  if (d(i.efficiencyFactor).lte(0)) throw new CalculationError('O fator de eficiência tem de ser positivo.', 'efficiencyFactor');
  if (!Number.isInteger(i.printDurationMinutes) || i.printDurationMinutes < 0)
    throw new CalculationError('A duração tem de ser um número inteiro de minutos não negativo.', 'printDurationMinutes');
  if (d(i.machineCostPerHour).lt(0)) throw new CalculationError('O custo da máquina por hora não pode ser negativo.', 'machineCostPerHour');
  if (!Number.isInteger(i.laborMinutes) || i.laborMinutes < 0)
    throw new CalculationError('O tempo de mão de obra tem de ser um número inteiro de minutos não negativo.', 'laborMinutes');
  if (d(i.laborHourlyRate).lt(0)) throw new CalculationError('O valor de mão de obra não pode ser negativo.', 'laborHourlyRate');
  if (d(i.additionalCost).lt(0)) throw new CalculationError('O custo adicional não pode ser negativo.', 'additionalCost');
  const margin = d(i.saleMarginRate);
  if (margin.lt(0) || margin.gte(1)) throw new CalculationError('A margem tem de estar entre 0% e menos de 100%.', 'saleMarginRate');
  if (d(i.vatRate).lt(0)) throw new CalculationError('O IVA não pode ser negativo.', 'vatRate');
  if (i.actualSalePrice !== null && d(i.actualSalePrice).lt(0))
    throw new CalculationError('O preço de venda não pode ser negativo.', 'actualSalePrice');
}

/** DuraçãoHoras = Horas + (Minutos / 60) */
export function durationHours(totalMinutes: number): Decimal {
  return d(totalMinutes).div(60);
}

/** CustoMaterial = (GramasFilamento / 1000) × PreçoFilamentoPorKg × FatorEficiência */
export function materialCost(grams: DecimalInput, pricePerKg: DecimalInput, efficiencyFactor: DecimalInput): Decimal {
  return d(grams).div(1000).mul(pricePerKg).mul(efficiencyFactor);
}

/** CustoMaquina = DuraçãoHoras × CustoMáquinaHora */
export function machineCost(totalMinutes: number, costPerHour: DecimalInput): Decimal {
  return durationHours(totalMinutes).mul(costPerHour);
}

/** CustoMaoObra = (MinutosMaoObra / 60) × ValorMaoObraPorHora */
export function laborCost(laborMinutes: number, hourlyRate: DecimalInput): Decimal {
  return d(laborMinutes).div(60).mul(hourlyRate);
}

/** SugestaoVendaSemIVA = Total / (1 - Margem) */
export function suggestedSaleWithoutVat(total: DecimalInput, marginRate: DecimalInput): Decimal {
  const margin = d(marginRate);
  if (margin.lt(0) || margin.gte(1)) throw new CalculationError('A margem tem de estar entre 0% e menos de 100%.', 'saleMarginRate');
  return d(total).div(d(1).minus(margin));
}

/** SugestaoVendaComIVA = SugestaoVendaSemIVA × (1 + IVA) */
export function suggestedSaleWithVat(withoutVat: DecimalInput, vatRate: DecimalInput): Decimal {
  return d(withoutVat).mul(d(1).plus(vatRate));
}

/** ValorMH = VendaPraticada / DuraçãoHoras — null se a duração for zero ou não houver venda. */
export function valuePerPrintHour(actualSalePrice: DecimalInput | null, totalMinutes: number): Decimal | null {
  if (actualSalePrice === null || totalMinutes <= 0) return null;
  return d(actualSalePrice).div(durationHours(totalMinutes));
}

/** Lucro por hora em cêntimos, usando o preço e custo apresentados do produto. */
export function profitPerPrintHourCents(saleCents: number | null, costCents: number, totalMinutes: number): number | null {
  if (saleCents === null || totalMinutes <= 0) return null;
  return d(saleCents).minus(costCents).mul(60).div(totalMinutes).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export function calculateProduct(i: ProductCalcInput): ProductCalcResult {
  validateProductCalcInput(i);
  const material = materialCost(i.filamentGrams, i.filamentPricePerKg, i.efficiencyFactor);
  const machine = machineCost(i.printDurationMinutes, i.machineCostPerHour);
  const labor = laborCost(i.laborMinutes, i.laborHourlyRate);
  const additional = d(i.additionalCost);
  const extras = d(i.extrasCost ?? 0);
  // Total = CustoMaterial + CustoMaquina + CustoMaoObra + CustoAdicional + Extras
  const total = material.plus(machine).plus(labor).plus(additional).plus(extras);
  const withoutVat = suggestedSaleWithoutVat(total, i.saleMarginRate);
  const withVat = suggestedSaleWithVat(withoutVat, i.vatRate);
  return {
    durationHours: durationHours(i.printDurationMinutes),
    materialCost: material,
    machineCost: machine,
    laborCost: labor,
    additionalCost: additional,
    extrasCost: extras,
    totalCost: total,
    suggestedSaleWithoutVat: withoutVat,
    suggestedSaleWithVat: withVat,
    valuePerPrintHour: valuePerPrintHour(i.actualSalePrice, i.printDurationMinutes),
  };
}

export interface ProductCalcCents {
  materialCostCents: number;
  machineCostCents: number;
  laborCostCents: number;
  additionalCostCents: number;
  extrasCostCents: number;
  totalCostCents: number;
  suggestedSaleWithoutVatCents: number;
  suggestedSaleWithVatCents: number;
  valuePerPrintHourCents: number | null;
}

/** Converte o resultado exato em cêntimos para persistência/apresentação. */
export function resultToCents(r: ProductCalcResult): ProductCalcCents {
  return {
    materialCostCents: toCents(r.materialCost),
    machineCostCents: toCents(r.machineCost),
    laborCostCents: toCents(r.laborCost),
    additionalCostCents: toCents(r.additionalCost),
    extrasCostCents: toCents(r.extrasCost),
    totalCostCents: toCents(r.totalCost),
    suggestedSaleWithoutVatCents: toCents(r.suggestedSaleWithoutVat),
    suggestedSaleWithVatCents: toCents(r.suggestedSaleWithVat),
    valuePerPrintHourCents: r.valuePerPrintHour === null ? null : toCents(r.valuePerPrintHour),
  };
}

/** Converte uma percentagem (ex. 15) numa proporção decimal em texto (ex. "0.15"). */
export function percentToRatio(percent: DecimalInput): string {
  return d(percent).div(100).toString();
}

/** Converte uma proporção (ex. "0.15") numa percentagem numérica (ex. 15). */
export function ratioToPercent(ratio: DecimalInput): number {
  return d(ratio).mul(100).toDecimalPlaces(6).toNumber();
}
