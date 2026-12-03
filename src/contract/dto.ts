// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/** Tipos das respostas da API (JSON). */
import type { OrderItemExtra, ProductExtra } from './extras.js';
import type { ContactSource, MovementType, OrderStatus, PrintStatus, StockStatus } from './schemas.js';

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
  /** Código (SKU) do catálogo Bambu Lab; null nas bobinas anteriores ao catálogo. */
  colorCode: string | null;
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

export interface CostDto {
  id: string;
  name: string;
  quantity: number;
  store: string | null;
  totalCents: number;
  /** Preço por unidade em cêntimos, com casas decimais. */
  unitCostCents: number;
  createdAt: string;
  updatedAt: string;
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
  /** Soma dos extras, arredondada ao cêntimo. */
  extrasCostCents: number;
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
  extras: ProductExtra[];
  actualSalePriceCents: number | null;
  printStatus: PrintStatus;
  notes: string | null;
  /** Link da imagem guardado (Google Drive ou URL). */
  imageRef: string | null;
  /** URL pronto a usar num <img> (resolvido pelo backend), ou null. */
  imageUrl: string | null;
  /** Página do modelo 3D (MakerWorld, Printables…). */
  modelUrl: string | null;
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
  /** Custo total = custos + impressoras + filamentos + produção. */
  overallCost: { costsCents: number; printersCents: number; filamentsCents: number; productionCents: number; totalCents: number };
  statusCounts: Record<PrintStatus, number>;
  recentProducts: ProductDto[];
  spools: FilamentDto[];
  stockAlerts: FilamentDto[];
}

export interface SystemStatusDto {
  /** Última cópia de segurança feita por este computador (null = ainda nenhuma). */
  lastBackupAt: string | null;
}

export interface OrderItemDto {
  id: string;
  productId: string | null;
  productName: string;
  /** URL da imagem do produto (se o produto ainda existir e tiver imagem). */
  productImageUrl: string | null;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  /** Preço atual do produto no catálogo (para mostrar desconto/acréscimo). null se o produto já não existir. */
  catalogPriceCents: number | null;
  lineTotalCents: number;
  /** Extras do produto nesta encomenda (os não incluídos já estão descontados em unitCostCents). */
  extras: OrderItemExtra[];
  printed: boolean;
  printedAt: string | null;
}

export interface OrderDto {
  id: string;
  number: number;
  customerName: string;
  contactSource: ContactSource;
  orderDate: string;
  status: OrderStatus;
  notes: string | null;
  items: OrderItemDto[];
  itemCount: number;
  printedCount: number;
  totalCents: number;
  costCents: number;
  /** Ganho estimado = total − custo de produção. */
  profitCents: number;
  readyAt: string | null;
  soldAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderListDto {
  items: OrderDto[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Record<OrderStatus, number>;
}

export interface SalesSummaryDto {
  salesCount: number;
  itemsSold: number;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  averageTicketCents: number;
}

export interface SalesListDto {
  summary: SalesSummaryDto;
  items: OrderDto[];
  total: number;
  page: number;
  pageSize: number;
}

/** Produto como opção de catálogo (pesquisa para encomendas). */
export interface CatalogProductDto {
  id: string;
  name: string;
  imageUrl: string | null;
  /** Preço por omissão: venda praticada ou, se não houver, preço sugerido com IVA. */
  priceCents: number;
  costCents: number;
  extras: ProductExtra[];
  spoolName: string;
  spoolColorHex: string | null;
}

/** Resultado de uma operação em massa: os registos não elegíveis são ignorados, com o motivo. */
export interface BulkResultDto {
  updated: number;
  skipped: Array<{ id: string; label: string; reason: string }>;
}

export interface BulkCreatedDto {
  created: number;
  /** Nomes/números criados, por ordem. */
  labels: string[];
}
