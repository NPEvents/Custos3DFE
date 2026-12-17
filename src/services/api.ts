import type {
  ApiErrorBody,
  BulkCreatedDto,
  BulkResultDto,
  CostDto,
  CostInput,
  FilamentBulkChanges,
  FilamentBulkCreateInput,
  OrderBulkChanges,
  OrderBulkCreateInput,
  CatalogProductDto,
  CatalogDto,
  CatalogInput,
  OrderDto,
  OrderSalePreviewDto,
  OrderInput,
  OrderListDto,
  OrderProductGroupDto,
  OrderListQuery,
  OrderStatus,
  DirectSaleInput,
  SaleUpdateInput,
  SalesListDto,
  SalesQuery,
  StockAdjustInput,
  StockCreateInput,
  StockEditInput,
  StockListDto,
  StockListQuery,
  StockAvailableQuery,
  StockItemDto,
  CalculationHistoryDto,
  DashboardSummaryDto,
  FilamentCreateInput,
  FilamentDto,
  FilamentUpdateInput,
  PrintStatus,
  PrinterDto,
  PrinterInput,
  PersonDetailDto,
  PersonInput,
  PersonSummaryDto,
  DebtSettlementDto,
  DebtSettlementInput,
  ProductDto,
  ProductInput,
  ProductListDto,
  ProductListQuery,
  ProductUpdateInput,
  SalesSettingsDto,
  SalesSettingsInput,
  StockMovementDto,
  StockMovementInput,
} from '../contract';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

/** URL base da API (vazio = mesma origem). */
export const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

/** Converte URLs relativos devolvidos pela API (ex.: imagens) em absolutos. */
export const apiUrl = (u: string | null): string | null => (u && u.startsWith('/') ? API_BASE + u : u);

async function request<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_BASE + url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: API_BASE ? 'include' : 'same-origin',
      signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'network_error', 'Não foi possível contactar o servidor. Verifique a ligação.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'error', err?.message ?? 'Ocorreu um erro inesperado.', err?.fields);
  }
  return data as T;
}

const qs = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : '';
};

export const api = {
  dashboard: () => request<DashboardSummaryDto>('GET', '/api/dashboard/summary'),

  persons: {
    list: () => request<PersonSummaryDto[]>('GET', '/api/persons'),
    get: (id: string) => request<PersonDetailDto>('GET', `/api/persons/${id}`),
    create: (b: PersonInput) => request<PersonSummaryDto>('POST', '/api/persons', b),
    update: (id: string, b: PersonInput) => request<PersonSummaryDto>('PUT', `/api/persons/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/api/persons/${id}`),
    settlements: () => request<DebtSettlementDto[]>('GET', '/api/persons/settlements'),
    settle: (b: DebtSettlementInput) => request<DebtSettlementDto>('POST', '/api/persons/settlements', b),
    removeSettlement: (id: string) => request<void>('DELETE', `/api/persons/settlements/${id}`),
  },

  printers: {
    list: () => request<PrinterDto[]>('GET', '/api/printers'),
    get: (id: string) => request<PrinterDto>('GET', `/api/printers/${id}`),
    create: (b: PrinterInput) => request<PrinterDto>('POST', '/api/printers', b),
    update: (id: string, b: PrinterInput) => request<PrinterDto>('PUT', `/api/printers/${id}`, b),
    setActive: (id: string, isActive: boolean) => request<PrinterDto>('PATCH', `/api/printers/${id}/active`, { isActive }),
  },

  settings: {
    get: () => request<SalesSettingsDto>('GET', '/api/settings/sales'),
    update: (b: SalesSettingsInput) => request<SalesSettingsDto>('PUT', '/api/settings/sales', b),
  },

  filaments: {
    list: () => request<FilamentDto[]>('GET', '/api/filaments'),
    get: (id: string) => request<FilamentDto>('GET', `/api/filaments/${id}`),
    remove: (id: string) => request<void>('DELETE', `/api/filaments/${id}`),
    create: (b: FilamentCreateInput) => request<FilamentDto>('POST', '/api/filaments', b),
    update: (id: string, b: FilamentUpdateInput) => request<FilamentDto>('PUT', `/api/filaments/${id}`, b),
    setActive: (id: string, isActive: boolean) => request<FilamentDto>('PATCH', `/api/filaments/${id}/active`, { isActive }),
    bulkCreate: (b: FilamentBulkCreateInput) => request<BulkCreatedDto>('POST', '/api/filaments/bulk-create', b),
    bulkUpdate: (ids: string[], changes: FilamentBulkChanges) => request<BulkResultDto>('POST', '/api/filaments/bulk-update', { ids, changes }),
    bulkMovement: (ids: string[], movement: StockMovementInput) => request<BulkResultDto>('POST', '/api/filaments/bulk-stock-movements', { ids, movement }),
    movements: (id: string) => request<StockMovementDto[]>('GET', `/api/filaments/${id}/stock-movements`),
    addMovement: (id: string, b: StockMovementInput) => request<{ filament: FilamentDto }>('POST', `/api/filaments/${id}/stock-movements`, b),
  },

  costs: {
    list: () => request<CostDto[]>('GET', '/api/costs'),
    create: (b: CostInput) => request<CostDto>('POST', '/api/costs', b),
    update: (id: string, b: CostInput) => request<CostDto>('PUT', `/api/costs/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/api/costs/${id}`),
    setLiquidated: (id: string, liquidated: boolean) => request<CostDto>('PATCH', `/api/costs/${id}/liquidated`, { liquidated }),
  },

  catalog: (search: string, limit = 8, signal?: AbortSignal) =>
    request<CatalogProductDto[]>('GET', `/api/catalog/products${qs({ search, limit })}`, undefined, signal),

  catalogs: {
    list: () => request<CatalogDto[]>('GET', '/api/catalogs'),
    create: (b: CatalogInput) => request<CatalogDto>('POST', '/api/catalogs', b),
    update: (id: string, b: CatalogInput) => request<CatalogDto>('PUT', `/api/catalogs/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/api/catalogs/${id}`),
  },

  stock: {
    page: (q: StockListQuery, signal?: AbortSignal) => request<StockListDto>('GET', `/api/stock${qs(q)}`, undefined, signal),
    items: (q: StockAvailableQuery, signal?: AbortSignal) => request<StockItemDto[]>('GET', `/api/stock/items${qs(q)}`, undefined, signal),
    adjust: (id: string, b: StockAdjustInput) => request<StockItemDto>('PATCH', `/api/stock/items/${id}`, b),
    create: (b: StockCreateInput) => request<StockItemDto[]>('POST', '/api/stock/items', b),
    edit: (id: string, b: StockEditInput) => request<StockItemDto>('PUT', `/api/stock/items/${id}`, b),
  },

  orders: {
    list: (q: OrderListQuery) => request<OrderListDto>('GET', `/api/orders${qs(q)}`),
    byProduct: (q: OrderListQuery, signal?: AbortSignal) => request<OrderProductGroupDto[]>('GET', `/api/orders/by-product${qs(q)}`, undefined, signal),
    get: (id: string) => request<OrderDto>('GET', `/api/orders/${id}`),
    create: (b: OrderInput) => request<OrderDto>('POST', '/api/orders', b),
    update: (id: string, b: OrderInput) => request<OrderDto>('PUT', `/api/orders/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/api/orders/${id}`),
    setStatus: (id: string, status: OrderStatus, stockQuantities?: Array<{ itemId: string; quantity: number }>, paid?: boolean) =>
      request<OrderDto>('PATCH', `/api/orders/${id}/status`, { status, stockQuantities, paid }),
    setPayment: (id: string, paid: boolean) => request<OrderDto>('PATCH', `/api/orders/${id}/payment`, { paid }),
    salePreview: (id: string) => request<OrderSalePreviewDto>('GET', `/api/orders/${id}/sale-preview`),
    bulkCreate: (b: OrderBulkCreateInput) => request<BulkCreatedDto>('POST', '/api/orders/bulk-create', b),
    bulkStatus: (ids: string[], status: OrderStatus) => request<BulkResultDto>('POST', '/api/orders/bulk-status', { ids, status }),
    bulkUpdate: (ids: string[], changes: OrderBulkChanges) => request<BulkResultDto>('POST', '/api/orders/bulk-update', { ids, changes }),
    bulkDelete: (ids: string[]) => request<BulkResultDto>('POST', '/api/orders/bulk-delete', { ids }),
    setItemPrinted: (id: string, itemId: string, printed: boolean, source?: 'new' | 'stock') =>
      request<OrderDto>('PATCH', `/api/orders/${id}/items/${itemId}/printed`, { printed, source }),
    setItemNotes: (id: string, itemId: string, notes: string | null) =>
      request<OrderDto>('PATCH', `/api/orders/${id}/items/${itemId}/notes`, { notes }),
    setCosts: (id: string, costs: Array<{ costId: string; quantity: number; unitCostCents?: number }>) =>
      request<OrderDto>('PATCH', `/api/orders/${id}/costs`, { costs }),
  },

  sales: (q: SalesQuery) => request<SalesListDto>('GET', `/api/sales${qs(q)}`),
  createSale: (b: DirectSaleInput) => request<OrderDto>('POST', '/api/sales', b),
  updateSale: (id: string, b: SaleUpdateInput) => request<OrderDto>('PUT', `/api/sales/${id}`, b),

  products: {
    list: (q: ProductListQuery) => request<ProductListDto>('GET', `/api/products${qs(q)}`),
    get: (id: string) => request<ProductDto>('GET', `/api/products/${id}`),
    history: (id: string) => request<CalculationHistoryDto[]>('GET', `/api/products/${id}/calculation-history`),
    create: (b: ProductInput) => request<ProductDto>('POST', '/api/products', b),
    update: (id: string, b: ProductUpdateInput) => request<ProductDto>('PUT', `/api/products/${id}`, b),
    recalculate: (id: string) => request<ProductDto>('POST', `/api/products/${id}/recalculate`),
    setStatus: (id: string, status: PrintStatus) => request<ProductDto>('PATCH', `/api/products/${id}/print-status`, { status }),
    remove: (id: string) => request<void>('DELETE', `/api/products/${id}`),
    bulkStatus: (ids: string[], status: PrintStatus) => request<BulkResultDto>('POST', '/api/products/bulk-status', { ids, status }),
    bulkPrice: (ids: string[], actualSalePriceCents: number) => request<BulkResultDto>('POST', '/api/products/bulk-update', { ids, changes: { actualSalePriceCents } }),
    bulkDelete: (ids: string[]) => request<BulkResultDto>('POST', '/api/products/bulk-delete', { ids }),
  },
};

export const errorMessage = (e: unknown): string => (e instanceof ApiError ? e.message : 'Ocorreu um erro inesperado.');
