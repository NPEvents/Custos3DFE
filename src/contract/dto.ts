// ⚠️ Ficheiro gerado por `npm run sync-contract` a partir de backend/src/contract. Não editar aqui.
/** Tipos das respostas da API (JSON). */
import type { OrderCost, OrderItemExtra, ProductExtra } from './extras.js';
import type { OrderItemFilament, ProductDimensions, ProductFilament, StockColor } from './materials.js';
import type { ContactSource, MovementType, OrderKind, OrderStatus, PrintStatus, StockStatus } from './schemas.js';

/** Pessoa que pagou uma compra (ou parte dela). */
export interface PersonRefDto {
  personId: string;
  name: string;
  amountCents: number;
}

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
  /** Quem pagou a compra (preço + custo extra inicial). */
  paidBy: PersonRefDto[];
  /** Quem paga a eletricidade desta máquina. */
  electricityPaidBy: PersonRefDto[];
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
  /** Ainda por usar (só tem o stock inicial): pode ser eliminada. As usadas ficam para o histórico. */
  unused: boolean;
  /** Quem pagou a bobina (preço por kg × peso inicial). */
  paidBy: PersonRefDto[];
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementDto {
  id: string;
  spoolId: string;
  productId: string | null;
  productName: string | null;
  /** Encomenda que gastou (ou devolveu) o filamento. */
  orderId: string | null;
  orderNumber: number | null;
  movementType: MovementType;
  /** Positivo = entrada, negativo = saída */
  quantityGrams: number;
  reason: string | null;
  balanceAfterGrams: number;
  createdAt: string;
}

export type CostStatus = 'active' | 'exhausted' | 'liquidated';

export interface CostDto {
  id: string;
  name: string;
  quantity: number;
  store: string | null;
  totalCents: number;
  /** Preço por unidade em cêntimos, com casas decimais. */
  unitCostCents: number;
  /** Unidades gastas nas encomendas (quantidade da linha × quantidade do extra). Liquidado = tudo. */
  usedQuantity: number;
  /** Unidades que ainda se podem usar (nunca negativo). */
  remainingQuantity: number;
  /** Valor já gasto: liquidado = valor final; senão unidades usadas × preço por unidade. */
  usedCents: number;
  /** Marcado à mão como totalmente usado. */
  liquidatedAt: string | null;
  /** active: ainda há unidades · exhausted: gastas nas encomendas · liquidated: marcado à mão. */
  status: CostStatus;
  /** Quem pagou (valor final da compra). */
  paidBy: PersonRefDto[];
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

export interface CatalogGroupDto {
  id: string;
  name: string;
}

export interface CatalogDto {
  id: string;
  name: string;
  groups: CatalogGroupDto[];
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Catálogo a que o produto pertence, com o grupo escolhido dentro dele. */
export interface ProductCatalogDto {
  catalogId: string;
  groupId: string;
}

export interface ProductDto extends ProductCalculationDto {
  id: string;
  name: string;
  isB2B: boolean;
  /** Catálogos do produto (vazio = sem catálogo). Em cada um, o grupo é obrigatório. */
  catalogs: ProductCatalogDto[];
  /** (Preço de venda praticado − custo total) / horas de impressão; null sem preço ou duração. */
  profitPerPrintHourCents: number | null;
  printer: { id: string; name: string };
  /** Filamentos usados (um por cor) e as gramas de cada um. */
  filaments: ProductFilament[];
  /** Soma das gramas dos filamentos. */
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
  /** Tamanho do modelo em mm (null = não indicado). */
  dimensions: ProductDimensions | null;
  snapshot: ProductSnapshotDto;
  calculationVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCatalogGroupDto {
  catalogId: string;
  catalogName: string;
  groupId: string;
  groupName: string;
}

export interface ProductListDto {
  items: ProductDto[];
  total: number;
  page: number;
  pageSize: number;
}

/** Pré-visualização calculada no frontend (mesmas fórmulas do contrato). */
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
}

export interface CalculationHistoryDto {
  id: string;
  calculationVersion: number;
  values: ProductCalculationDto & { snapshot: ProductSnapshotDto };
  createdAt: string;
}

export interface DashboardSummaryDto {
  productCount: number;
  unpaidOrders: number;
  totalCostCents: number;
  /** Valor vendido (incluído no total realizado) e valor estimado em processamento. */
  sales: { soldCents: number; processingCents: number; totalCents: number };
  /** Valor das encomendas menos custos de produção, com base nos custos guardados nas linhas. */
  profit: { soldCents: number; processingCents: number; totalCents: number };
  /** Stock disponível; os valores estimados excluem unidades cujo produto já não tem preço. */
  stock: { totalUnits: number; totalCostCents: number; estimatedSaleCents: number; estimatedProfitCents: number; unpricedUnits: number };
  /** Despesas = compras e eletricidade estimada; produção é apresentada separadamente. */
  overallCost: { costsCents: number; printersCents: number; filamentsCents: number; productionCents: number; totalCents: number };
  balance: { expensesCents: number; energyCostCents: number; receivedCents: number; balanceCents: number; breakEvenCents: number };
  statusCounts: Record<PrintStatus, number>;
  /** Produto mais vendido (unidades em encomendas vendidas; empate: maior valor). null = ainda sem vendas. */
  topProduct: TopProductDto | null;
  recentProducts: ProductDto[];
  spools: FilamentDto[];
  stockAlerts: FilamentDto[];
  /** Valores pagos por cada pessoa (compras + eletricidade) e o que já abateu. */
  persons: PersonSummaryDto[];
  /** Últimos abates de dívida (para a lista do dashboard). */
  recentSettlements: DebtSettlementDto[];
}

/** Resumo de uma pessoa: quanto pagou, quanto já abateu e quanto ainda lhe devem. */
export interface PersonSummaryDto {
  id: string;
  name: string;
  /** Total pago por esta pessoa (custos, filamentos, máquinas, eletricidade). */
  paidTotalCents: number;
  /** Abates que esta pessoa fez a outras (devolveu dinheiro a quem tinha pago por ela). */
  paidToOthersCents: number;
  /** Abates recebidos (outros devolveram-lhe parte do que pagou). */
  receivedCents: number;
  /** Quanto ainda tem a receber: saldo positivo (0 se deve). */
  receivableCents: number;
  /** Quanto deve: saldo negativo em valor positivo (0 se tem a receber). */
  payableCents: number;
  /** Saldo = pago + abates feitos − abates recebidos (o que gastou do próprio bolso). Positivo = tem a receber; negativo = deve. */
  balanceCents: number;
  /** Valores pagos por categoria. */
  byCategory: { costsCents: number; filamentsCents: number; printersCents: number; electricityCents: number };
}

export type PaymentCategory = 'costs' | 'filaments' | 'printers' | 'electricity';

/** Um pagamento feito por uma pessoa (linha do detalhe/histórico). */
export interface PersonPaymentDto {
  id: string;
  category: PaymentCategory;
  /** Descrição do item (nome do custo/bobina/impressora, ou «Eletricidade — nome»). */
  label: string;
  amountCents: number;
  /** Quantas pessoas dividiram este valor (1 = só esta). */
  splitCount: number;
  /** Valor total do item dividido por várias pessoas (0 se for só esta). */
  totalItemCents: number;
  /** Encomenda/produto associado à eletricidade, se existir. */
  reference?: string | null;
  /** Outras pessoas que dividiram o valor. */
  sharedWith: Array<{ personId: string; name: string; amountCents: number }>;
  createdAt: string;
  /** Id da origem (custo/bobina/impressora/energia), para ligação. */
  sourceId?: string | null;
}

/** Abate de dívida (uma pessoa paga à outra). */
export interface DebtSettlementDto {
  id: string;
  fromPersonId: string;
  fromName: string;
  toPersonId: string;
  toName: string;
  amountCents: number;
  notes: string | null;
  createdAt: string;
}

export interface PersonDetailDto {
  person: PersonSummaryDto;
  payments: PersonPaymentDto[];
  /** Abates em que esta pessoa participou (pagou ou recebeu). */
  settlements: DebtSettlementDto[];
}

export interface PersonsListDto {
  persons: PersonSummaryDto[];
  totalPaidCents: number;
  totalSettledCents: number;
}

export interface TopProductDto {
  /** null se o produto já foi eliminado do catálogo. */
  productId: string | null;
  name: string;
  /** Unidades vendidas. */
  quantity: number;
  /** Valor vendido. */
  revenueCents: number;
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
  lineCostCents: number;
  /** Preço atual do produto no catálogo (para mostrar desconto/acréscimo). null se o produto já não existir. */
  catalogPriceCents: number | null;
  lineTotalCents: number;
  /** Extras do produto nesta encomenda (os não incluídos já estão descontados em unitCostCents). */
  extras: OrderItemExtra[];
  /** Bobinas usadas em cada filamento. null = linha antiga (o consumo ficou registado no produto). */
  filaments: OrderItemFilament[] | null;
  /** Custo unitário do produto sem o material (com todos os extras); null nas linhas antigas. */
  baseUnitCostCents: number | null;
  /** Encomendas: produto em stock de onde saiu (null = impresso para esta encomenda). */
  stockItemId: string | null;
  /** Cores do produto em stock de onde saiu. */
  stockColors: StockColor[] | null;
  /** Notas/observações deste produto nesta encomenda (independentes das notas da encomenda). */
  notes: string | null;
  printed: boolean;
  printedAt: string | null;
}

export interface OrderDto {
  id: string;
  number: number;
  kind: OrderKind;
  inventoryFlow: boolean;
  customerName: string;
  /** null nos stocks. */
  contactSource: ContactSource | null;
  orderDate: string;
  status: OrderStatus;
  paid: boolean;
  notes: string | null;
  /** Custos adicionais escolhidos para esta encomenda/venda (embalagem, portes…). */
  costs: OrderCost[];
  /** Soma dos custos adicionais, em cêntimos. */
  extraCostsCents: number;
  items: OrderItemDto[];
  itemCount: number;
  printedCount: number;
  totalCents: number;
  /** Custo de produção dos produtos + custos adicionais. */
  costCents: number;
  /** Ganho estimado = total − custo. */
  profitCents: number;
  readyAt: string | null;
  soldAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSalePreviewDto {
  items: Array<{ itemId: string; productName: string; quantity: number; available: number; stockKey: string }>;
}

export interface OrderListDto {
  items: OrderDto[];
  unpaidCount: number;
  /** Valor das encomendas vendidas por pagar (aparecem na vista «Todas»). */
  unpaidCents: number;
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Record<OrderStatus, number>;
  /** Valor das encomendas listadas (todos os estados), com a pesquisa e o período aplicados. */
  totalCents: number;
  /** Valor das encomendas listadas por estado, com a pesquisa e o período aplicados. */
  statusTotalCents: Record<OrderStatus, number>;
}

export interface OrderProductGroupDto {
  productId: string | null;
  productName: string;
  productImageUrl: string | null;
  totalQuantity: number;
  lines: Array<{
    orderId: string;
    orderNumber: number;
    customerName: string;
    orderDate: string;
    status: OrderStatus;
    item: OrderItemDto;
  }>;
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

/** Produto em stock (uma entrada por produto + cores). */
export interface StockItemDto {
  id: string;
  productId: string;
  productName: string;
  imageUrl: string | null;
  /** Cor de cada filamento (a da bobina usada). */
  colors: StockColor[];
  quantity: number;
  /** Custo médio por unidade. */
  unitCostCents: number;
  /** Preço do produto (null se o produto foi eliminado). */
  priceCents: number | null;
  /** Filamentos do produto (gramas por unidade), para escolher bobinas ao adicionar mais. null = produto eliminado. */
  filaments: ProductFilament[] | null;
  /**
   * Bobinas da última impressão (por filamento, gramas por unidade): para editar, mostram as bobinas
   * de onde saiu o filamento. null = desconhecidas (stock antigo).
   */
  usedFilaments: OrderItemFilament[] | null;
  untrackedQuantity: number;
  extras: OrderItemExtra[];
  /** Unidades do produto pedidas por encomendas por imprimir / em impressão (todas as cores). */
  orderedUnits: number;
  /** Quantas destas unidades ficam livres depois de servir as encomendas (0 = todas pedidas). */
  available: number;
  updatedAt: string;
}

/** Página de produtos em stock; os totais são de todas as páginas (com a pesquisa aplicada). */
export interface StockListDto {
  items: StockItemDto[];
  total: number;
  page: number;
  pageSize: number;
  /** Unidades em stock. */
  totalUnits: number;
  /** Custo das unidades em stock (quantidade × custo por unidade). */
  totalCostCents: number;
}

/** Produto como opção de catálogo (pesquisa para encomendas). */
export interface CatalogProductDto {
  id: string;
  name: string;
  imageUrl: string | null;
  /** Preço por omissão: venda praticada ou, se não houver, preço sugerido com IVA. */
  priceCents: number;
  /** Custo estimado (com o filamento por omissão). */
  costCents: number;
  /** Parte do custo que é material estimado (substituída pelo das bobinas na encomenda). */
  materialCostCents: number;
  extras: ProductExtra[];
  filaments: ProductFilament[];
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
