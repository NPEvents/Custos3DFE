// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/**
 * Cálculo de um produto a partir de parâmetros e entradas já resolvidos. É partilhado: o backend usa-o
 * ao gravar e o frontend na pré-visualização (sem pedidos à API).
 */
import { calculateProduct, centsToEuros, Decimal, machineCostPerHour, percentToRatio, resultToCents, type PrinterCostParams, type ProductCalcCents } from './formulas.js';
import { extrasExactCents, type ProductExtra } from './extras.js';
import { DEFAULT_FILAMENT, type ProductFilament } from './materials.js';

export interface PrinterParamsStored {
  purchasePriceCents: number;
  initialExtraCostCents: number;
  lifespanYears: string;
  uptimeRatio: string;
  annualMaintenanceCents: number;
  powerWatts: string;
  electricityPricePerKwh: string;
  bufferFactor: string;
}

export function printerCostParams(p: PrinterParamsStored): PrinterCostParams {
  return {
    purchasePrice: centsToEuros(p.purchasePriceCents),
    initialExtraCost: centsToEuros(p.initialExtraCostCents),
    lifespanYears: p.lifespanYears,
    uptimeRatio: p.uptimeRatio,
    annualMaintenance: centsToEuros(p.annualMaintenanceCents),
    powerWatts: p.powerWatts,
    electricityPricePerKwh: p.electricityPricePerKwh,
    bufferFactor: p.bufferFactor,
  };
}

/** Custo máquina/hora com precisão total, como string decimal (para guardar). */
export function computeMachineCostPerHour(p: PrinterParamsStored): string {
  return machineCostPerHour(printerCostParams(p)).toSignificantDigits(30).toString();
}

/** Valores do formulário da impressora (percentagem de uptime) → parâmetros guardados. */
export function printerParamsFromInput(input: {
  purchasePriceCents: number;
  initialExtraCostCents: number;
  lifespanYears: number;
  uptimePercent: number;
  annualMaintenanceCents: number;
  powerWatts: number;
  electricityPricePerKwh: number;
  bufferFactor: number;
}): PrinterParamsStored {
  const dec = (n: number) => new Decimal(String(n)).toString();
  return {
    purchasePriceCents: input.purchasePriceCents,
    initialExtraCostCents: input.initialExtraCostCents,
    lifespanYears: dec(input.lifespanYears),
    uptimeRatio: percentToRatio(String(input.uptimePercent)),
    annualMaintenanceCents: input.annualMaintenanceCents,
    powerWatts: dec(input.powerWatts),
    electricityPricePerKwh: dec(input.electricityPricePerKwh),
    bufferFactor: dec(input.bufferFactor),
  };
}

/** Taxas e preços usados no cálculo (sem o snapshot da impressora). */
export interface CalcRates {
  filamentPricePerKgCents: number;
  efficiencyFactor: string;
  machineCostPerHour: string;
  vatRate: string;
  saleMarginRate: string;
  laborHourlyRateCents: number;
}

export interface CalcInputs {
  filamentMg: number;
  printDurationMinutes: number;
  laborMinutes: number;
  additionalCostCents: number;
  /** Soma exata dos extras, em cêntimos com casas decimais. */
  extrasExactCents: number;
  actualSalePriceCents: number | null;
}

/** Gramas (máx. 2 casas decimais) → miligramas inteiros. */
export const gramsToMg = (g: number): number => new Decimal(g).mul(1000).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

/** Entradas do formulário/API → entradas do cálculo (o material é a soma dos filamentos). */
export function calcInputs(
  input: { filaments: ProductFilament[]; printHours: number; printMinutes: number; laborMinutes: number; additionalCostCents: number; actualSalePriceCents: number | null },
  extras: ProductExtra[],
): CalcInputs {
  return {
    filamentMg: input.filaments.reduce((s, f) => s + gramsToMg(f.grams), 0),
    printDurationMinutes: input.printHours * 60 + input.printMinutes,
    laborMinutes: input.laborMinutes,
    additionalCostCents: input.additionalCostCents,
    extrasExactCents: extrasExactCents(extras),
    actualSalePriceCents: input.actualSalePriceCents,
  };
}

export function computeProductCents(params: CalcRates, inputs: CalcInputs): ProductCalcCents {
  const result = calculateProduct({
    filamentGrams: new Decimal(inputs.filamentMg).div(1000), // mg → g
    filamentPricePerKg: centsToEuros(params.filamentPricePerKgCents),
    efficiencyFactor: params.efficiencyFactor,
    printDurationMinutes: inputs.printDurationMinutes,
    machineCostPerHour: params.machineCostPerHour,
    laborMinutes: inputs.laborMinutes,
    laborHourlyRate: centsToEuros(params.laborHourlyRateCents),
    additionalCost: centsToEuros(inputs.additionalCostCents),
    extrasCost: centsToEuros(inputs.extrasExactCents),
    saleMarginRate: params.saleMarginRate,
    vatRate: params.vatRate,
    actualSalePrice: inputs.actualSalePriceCents === null ? null : centsToEuros(inputs.actualSalePriceCents),
  });
  return resultToCents(result);
}

/** Parâmetros atuais a partir dos dados que o frontend já tem (impressora, definições); filamento por omissão. */
export function ratesFromCurrent(
  printer: { machineCostPerHour: string },
  settings: { vatPercent: number; marginPercent: number; laborHourlyRateCents: number },
): CalcRates {
  return {
    filamentPricePerKgCents: DEFAULT_FILAMENT.pricePerKgCents,
    efficiencyFactor: String(DEFAULT_FILAMENT.efficiencyFactor),
    machineCostPerHour: printer.machineCostPerHour,
    vatRate: percentToRatio(String(settings.vatPercent)),
    saleMarginRate: percentToRatio(String(settings.marginPercent)),
    laborHourlyRateCents: settings.laborHourlyRateCents,
  };
}

/**
 * Parâmetros de um produto em edição sem recálculo: mantém o snapshot; se a impressora mudou, usa
 * o custo/hora atual da nova (as mesmas regras do backend ao gravar).
 */
export function ratesForEdit(
  snapshot: { filamentPricePerKgCents: number; efficiencyFactor: number; machineCostPerHour: string; vatPercent: number; marginPercent: number; laborHourlyRateCents: number },
  current: CalcRates,
  samePrinter: boolean,
): CalcRates {
  return {
    filamentPricePerKgCents: snapshot.filamentPricePerKgCents,
    efficiencyFactor: String(snapshot.efficiencyFactor),
    machineCostPerHour: samePrinter ? snapshot.machineCostPerHour : current.machineCostPerHour,
    vatRate: percentToRatio(String(snapshot.vatPercent)),
    saleMarginRate: percentToRatio(String(snapshot.marginPercent)),
    laborHourlyRateCents: snapshot.laborHourlyRateCents,
  };
}
