import type { OrderListQuery, OrderStatus, PrintStatus, ProductListQuery, SalesQuery } from '../contract';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';

export const keys = {
  dashboard: ['dashboard'] as const,
  printers: ['printers'] as const,
  settings: ['settings'] as const,
  filaments: ['filaments'] as const,
  movements: (id: string) => ['filaments', id, 'movements'] as const,
  products: ['products'] as const,
  productList: (q: ProductListQuery) => ['products', 'list', q] as const,
  product: (id: string) => ['products', 'detail', id] as const,
  history: (id: string) => ['products', 'detail', id, 'history'] as const,
  orders: ['orders'] as const,
  orderList: (q: OrderListQuery) => ['orders', 'list', q] as const,
  order: (id: string) => ['orders', 'detail', id] as const,
  sales: (q: SalesQuery) => ['orders', 'sales', q] as const,
};

export const useDashboard = () => useQuery({ queryKey: keys.dashboard, queryFn: api.dashboard });
export const usePrinters = () => useQuery({ queryKey: keys.printers, queryFn: api.printers.list });
export const useSalesSettings = () => useQuery({ queryKey: keys.settings, queryFn: api.settings.get });
export const useFilaments = () => useQuery({ queryKey: keys.filaments, queryFn: api.filaments.list });
export const useMovements = (id: string | null) =>
  useQuery({ queryKey: keys.movements(id ?? ''), queryFn: () => api.filaments.movements(id!), enabled: !!id });
export const useProducts = (q: ProductListQuery) =>
  useQuery({ queryKey: keys.productList(q), queryFn: () => api.products.list(q), placeholderData: keepPreviousData });
export const useProduct = (id: string | undefined) =>
  useQuery({ queryKey: keys.product(id ?? ''), queryFn: () => api.products.get(id!), enabled: !!id });
export const useCalcHistory = (id: string | undefined) =>
  useQuery({ queryKey: keys.history(id ?? ''), queryFn: () => api.products.history(id!), enabled: !!id });

/** Invalida tudo o que depende de produtos/stock. */
export function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.products }),
      qc.invalidateQueries({ queryKey: keys.filaments }),
      qc.invalidateQueries({ queryKey: keys.dashboard }),
      qc.invalidateQueries({ queryKey: keys.printers }),
    ]);
}

export function useSetPrintStatus() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PrintStatus }) => api.products.setStatus(id, status),
    onSuccess: () => invalidate(),
  });
}

export const useOrders = (q: OrderListQuery) =>
  useQuery({ queryKey: keys.orderList(q), queryFn: () => api.orders.list(q), placeholderData: keepPreviousData });
export const useOrder = (id: string | undefined) =>
  useQuery({ queryKey: keys.order(id ?? ''), queryFn: () => api.orders.get(id!), enabled: !!id });
export const useSales = (q: SalesQuery) =>
  useQuery({ queryKey: keys.sales(q), queryFn: () => api.sales(q), placeholderData: keepPreviousData });

/** Invalida encomendas e vendas (a lista de vendas também usa a chave «orders»). */
export function useInvalidateOrders() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: keys.orders });
}

export function useSetOrderStatus() {
  const invalidate = useInvalidateOrders();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) => api.orders.setStatus(id, status),
    onSuccess: () => invalidate(),
  });
}
