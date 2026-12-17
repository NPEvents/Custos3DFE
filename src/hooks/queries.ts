import type { OrderDto, OrderListDto, OrderListQuery, PrintStatus, ProductDto, ProductListDto, ProductListQuery, SalesQuery, StockAvailableQuery, StockListQuery } from '../contract';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';

export const keys = {
  dashboard: ['dashboard'] as const,
  persons: ['persons'] as const,
  person: (id: string) => ['persons', 'detail', id] as const,
  printers: ['printers'] as const,
  settings: ['settings'] as const,
  filaments: ['filaments'] as const,
  costs: ['costs'] as const,
  catalogs: ['catalogs'] as const,
  movements: (id: string) => ['filaments', id, 'movements'] as const,
  products: ['products'] as const,
  productList: (q: ProductListQuery) => ['products', 'list', q] as const,
  product: (id: string) => ['products', 'detail', id] as const,
  history: (id: string) => ['products', 'detail', id, 'history'] as const,
  orders: ['orders'] as const,
  orderList: (q: OrderListQuery) => ['orders', 'list', q] as const,
  order: (id: string) => ['orders', 'detail', id] as const,
  sales: (q: SalesQuery) => ['orders', 'sales', q] as const,
  /** Fica debaixo de «orders»: muda sempre que as encomendas ou os stocks mudam. */
  stockItems: (q: StockAvailableQuery) => ['orders', 'stock-items', q] as const,
  stockPage: (q: StockListQuery) => ['orders', 'stock-items', 'page', q] as const,
};

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: api.dashboard });
export const usePersons = () => useQuery({ queryKey: keys.persons, queryFn: api.persons.list });
export const usePerson = (id: string | undefined) =>
  useQuery({ queryKey: keys.person(id ?? ''), queryFn: () => api.persons.get(id!), enabled: !!id });
export const usePrinters = () => useQuery({ queryKey: keys.printers, queryFn: api.printers.list });
export const useSalesSettings = () => useQuery({ queryKey: keys.settings, queryFn: api.settings.get });
export const useFilaments = () => useQuery({ queryKey: keys.filaments, queryFn: api.filaments.list });
export const useCosts = () => useQuery({ queryKey: keys.costs, queryFn: api.costs.list });
export const useCatalogs = () => useQuery({ queryKey: keys.catalogs, queryFn: api.catalogs.list });
export const useMovements = (id: string | null) =>
  useQuery({ queryKey: keys.movements(id ?? ''), queryFn: () => api.filaments.movements(id!), enabled: !!id });
export const useProducts = (q: ProductListQuery) =>
  useQuery({
    queryKey: keys.productList(q),
    queryFn: () => api.products.list(q),
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2].includeB2B === q.includeB2B ? previous : undefined,
  });
export const useProduct = (id: string | undefined) =>
  useQuery({ queryKey: keys.product(id ?? ''), queryFn: () => api.products.get(id!), enabled: !!id });
export const useCalcHistory = (id: string | undefined) =>
  useQuery({ queryKey: keys.history(id ?? ''), queryFn: () => api.products.history(id!), enabled: !!id });

/**
 * Regra para poupar operações da base de dados: quando a API já devolve o registo alterado,
 * atualiza-se a cache com ele em vez de voltar a pedir as listas. `refetchType: 'none'` marca os
 * dados como antigos sem os pedir; só são pedidos quando o ecrã que os usa for aberto.
 */

/** Invalida tudo o que depende de produtos/stock. */
export function useInvalidateAll() {
  const qc = useQueryClient();
  return (refetchType: 'active' | 'none' = 'active') =>
    Promise.all([keys.products, keys.filaments, keys.dashboard, keys.printers, keys.catalogs, ['catalog']].map((queryKey) => qc.invalidateQueries({ queryKey, refetchType })));
}

/** Alterações de produtos que não mexem no stock (estado, preço). */
export function useInvalidateProducts() {
  const qc = useQueryClient();
  return () => Promise.all([keys.products, keys.dashboard, ['catalog']].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useInvalidateFilaments() {
  const qc = useQueryClient();
  return () => Promise.all([keys.filaments, keys.dashboard, keys.persons].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useInvalidateCosts() {
  const qc = useQueryClient();
  return () => Promise.all([keys.costs, keys.dashboard, keys.persons].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/** Pessoas, saldos e abates: invalida também o dashboard (que mostra os saldos). */
export function useInvalidatePersons() {
  const qc = useQueryClient();
  return () => Promise.all([keys.persons, keys.dashboard].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/** Coloca na cache o produto devolvido pela API (detalhe e listas). */
export function useApplyProduct() {
  const qc = useQueryClient();
  return (p: ProductDto) => {
    qc.setQueryData(keys.product(p.id), p);
    for (const [queryKey, data] of qc.getQueriesData<ProductListDto>({ queryKey: ['products', 'list'] })) {
      if (!data) continue;
      const params = queryKey[2];
      const includeB2B = typeof params === 'object' && params !== null && 'includeB2B' in params && params.includeB2B === true;
      const remove = p.isB2B && !includeB2B && data.items.some((item) => item.id === p.id);
      qc.setQueryData<ProductListDto>(queryKey, {
        ...data,
        total: data.total - (remove ? 1 : 0),
        items: data.items.flatMap((item) => (item.id === p.id ? (remove ? [] : [p]) : [item])),
      });
    }
  };
}

export function useSetPrintStatus() {
  const qc = useQueryClient();
  const apply = useApplyProduct();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PrintStatus }) => api.products.setStatus(id, status),
    onSuccess: async (p) => {
      await Promise.all([['products', 'list'], keys.dashboard].map((queryKey) => qc.invalidateQueries({ queryKey, refetchType: 'none' })));
      apply(p);
    },
  });
}

export const useOrders = (q: OrderListQuery) =>
  useQuery({ queryKey: keys.orderList(q), queryFn: () => api.orders.list(q), placeholderData: keepPreviousData });
export const useOrdersByProduct = (q: OrderListQuery, enabled: boolean) =>
  useQuery({ queryKey: ['orders', 'by-product', q], queryFn: ({ signal }) => api.orders.byProduct(q, signal), enabled });
export const useOrder = (id: string | undefined) =>
  useQuery({ queryKey: keys.order(id ?? ''), queryFn: () => api.orders.get(id!), enabled: !!id });
export const useStockItems = (q: StockAvailableQuery, enabled = true) =>
  useQuery({ queryKey: keys.stockItems(q), queryFn: ({ signal }) => api.stock.items(q, signal), placeholderData: keepPreviousData, enabled });
/** Tabela «Produtos em stock» (paginada). */
export const useStockPage = (q: StockListQuery) =>
  useQuery({ queryKey: keys.stockPage(q), queryFn: ({ signal }) => api.stock.page(q, signal), placeholderData: keepPreviousData });
export const useSales = (q: SalesQuery) =>
  useQuery({ queryKey: keys.sales(q), queryFn: () => api.sales(q), placeholderData: keepPreviousData });

/**
 * Invalida encomendas e vendas (a lista de vendas também usa a chave «orders»). Os custos ficam
 * marcados como antigos (o uso dos extras vem das encomendas) e só são pedidos ao abrir o ecrã.
 */
export function useInvalidateOrders() {
  const qc = useQueryClient();
  // As encomendas gastam extras e bobinas: esses ecrãs recarregam quando forem abertos
  // deletedId: encomenda acabada de eliminar (o detalhe dela não volta a ser pedido)
  return (deletedId?: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.orders, predicate: (q) => !deletedId || q.queryKey[2] !== deletedId }),
      ...[keys.costs, keys.filaments, keys.dashboard].map((queryKey) => qc.invalidateQueries({ queryKey, refetchType: 'none' })),
    ]);
}

/**
 * Coloca na cache a encomenda devolvida pela API. As listas só são pedidas de novo se o estado
 * mudou (contadores e filtros); marcar uma peça como impressa não custa nenhuma leitura extra.
 */
export function useApplyOrder() {
  const qc = useQueryClient();
  return async (o: OrderDto, previousStatus?: OrderDto['status']) => {
    qc.setQueryData(keys.order(o.id), o);
    qc.setQueriesData<OrderListDto>({ queryKey: ['orders', 'list'] }, (d) => d && { ...d, items: d.items.map((i) => (i.id === o.id ? o : i)) });
    await Promise.all([
      ...(o.status !== previousStatus ? [['orders', 'list'], ['orders', 'sales']].map((queryKey) => qc.invalidateQueries({ queryKey })) : []),
      qc.invalidateQueries({ queryKey: ['orders', 'by-product'] }),
      qc.invalidateQueries({ queryKey: ['orders', 'stock-items'] }),
      ...[keys.filaments, keys.dashboard].map((queryKey) => qc.invalidateQueries({ queryKey, refetchType: 'none' })),
    ]);
  };
}
