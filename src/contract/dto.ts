// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/** Tipos das respostas da API (JSON). */
import type { MovementType, PrintStatus, StockStatus } from './schemas.js';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export interface PrinterDto {
  id: string;
  name: string;
  purchasePriceCents: number;
  initialExtraCostCents: number;
  lifespanYears: number;
  uptimePercent: number;
  annualMaintenanceCents: number;
  powerWatts: number;
  electricityPricePerKwh: number;
  bufferFactor: number;
  /** Custo máquina/hora com precisão total (string decimal). */
  machineCostPerHour: string;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SalesSettingsDto {
  id: string;
  vatPercent: number;
  marginPercent: number;
  laborHourlyRateCents: number;
  updatedAt: string;
}

export interface FilamentDto {
  id: string;
  name: string;
  brand: string | null;
  materialType: string | null;
  color: string | null;
  colorHex: string | null;
  pricePerKgCents: number;
  efficiencyFactor: number;
  initialWeightGrams: number;
  lowStockThresholdGrams: number;
  currentStockGrams: number;
  stockStatus: StockStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementDto {
  id: string;
  spoolId: string;
  productId: string | null;
  productName: string | null;
  movementType: MovementType;
  /** Positivo = entrada, negativo = saída */
  quantityGrams: number;
  reason: string | null;
  balanceAfterGrams: number;
  createdAt: string;
}

export interface ProductSnapshotDto {
  filamentPricePerKgCents: number;
  efficiencyFactor: number;
  machineCostPerHour: string;
  vatPercent: number;
  marginPercent: number;
  laborHourlyRateCents: number;
  printer: {
    name: string;
    purchasePriceCents: number;
    initialExtraCostCents: number;
    lifespanYears: number;
    uptimePercent: number;
    annualMaintenanceCents: number;
    powerWatts: number;
    electricityPricePerKwh: number;
    bufferFactor: number;
  };
}

export interface ProductCalculationDto {
  durationMinutes: number;
  materialCostCents: number;
  machineCostCents: number;
  laborCostCents: number;
  additionalCostCents: number;
  totalCostCents: number;
  suggestedSaleWithoutVatCents: number;
  suggestedSaleWithVatCents: number;
  valuePerPrintHourCents: number | null;
}

export interface ProductDto extends ProductCalculationDto {
  id: string;
  name: string;
  spool: { id: string; name: string; materialType: string | null; color: string | null; colorHex: string | null; brand: string | null };
  printer: { id: string; name: string };
  filamentGrams: number;
  printHours: number;
  printMinutes: number;
  laborMinutes: number;
  actualSalePriceCents: number | null;
  printStatus: PrintStatus;
  notes: string | null;
  /** Link da imagem guardado (Google Drive ou URL). */
  imageRef: string | null;
  /** URL pronto a usar num <img> (resolvido pelo backend), ou null. */
  imageUrl: string | null;
  snapshot: ProductSnapshotDto;
  calculationVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductListDto {
  items: ProductDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProductPreviewDto extends ProductCalculationDto {
  /** Parâmetros que seriam usados ao gravar. */
  parameters: {
    filamentPricePerKgCents: number;
    efficiencyFactor: number;
    machineCostPerHour: string;
    vatPercent: number;
    marginPercent: number;
    laborHourlyRateCents: number;
    source: 'current' | 'snapshot' | 'mixed';
  };
  stock: { availableGrams: number; sufficient: boolean };
}

export interface CalculationHistoryDto {
  id: string;
  calculationVersion: number;
  values: ProductCalculationDto & { snapshot: ProductSnapshotDto };
  createdAt: string;
}

export interface DashboardSummaryDto {
  productCount: number;
  totalCostCents: number;
  totalSalesCents: number;
  statusCounts: Record<PrintStatus, number>;
  recentProducts: ProductDto[];
  spools: FilamentDto[];
  stockAlerts: FilamentDto[];
}

export interface SystemStatusDto {
  /** Última cópia de segurança feita por este computador (null = ainda nenhuma). */
  lastBackupAt: string | null;
}
