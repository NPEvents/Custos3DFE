import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { Alert, Button, FormControlLabel, Menu, MenuItem, Radio, RadioGroup, Stack, TextField } from '@mui/material';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { orderStatusColors, statusIcon } from '../../components/orderStatus';
import { useToast } from '../../components/toast';
import { ORDER_STATUSES, STOCK_STATUSES, statusLabel, type OrderDto, type OrderKind, type OrderSalePreviewDto, type OrderStatus } from '../../contract';
import { formatCents, formatOrderNumber } from '../../lib/format';
import { useApplyOrder, useInvalidateOrders } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';
import { SpoolShortageAlert } from './SpoolShortageAlert';

type Action = OrderStatus | 'delete';

const label = (s: OrderStatus, kind: OrderKind = 'order') => `«${statusLabel(s, kind)}»`;
const isSale = (o: OrderDto) => o.status === 'sold';
const nameOf = (o: OrderDto) => `${o.kind === 'stock' ? 'O stock' : isSale(o) ? 'A venda' : 'A encomenda'} ${formatOrderNumber(o.number)}`;
const deletedLabel = (o: OrderDto) => (o.kind === 'stock' ? 'Stock eliminado.' : isSale(o) ? 'Venda eliminada.' : 'Encomenda eliminada.');
const products = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

export function initialStockQuantities(items: OrderSalePreviewDto['items']): Record<string, number> {
  const remaining = new Map<string, number>();
  const next: Record<string, number> = {};
  for (const item of items) {
    const available = remaining.get(item.stockKey) ?? item.available;
    next[item.itemId] = Math.min(item.quantity, available);
    remaining.set(item.stockKey, available - next[item.itemId]!);
  }
  return next;
}

export function validStockQuantities(items: OrderSalePreviewDto['items'], quantities: Record<string, number>): boolean {
  return items.every((item) =>
    Number.isInteger(quantities[item.itemId]) && quantities[item.itemId]! >= 0 && quantities[item.itemId]! <= item.quantity &&
    items.filter((other) => other.stockKey === item.stockKey).reduce((sum, other) => sum + (quantities[other.itemId] ?? 0), 0) <= item.available
  );
}

/**
 * Efeitos das transições nas encomendas antigas e em stocks antigos.
 */
export function statusEffects(orders: OrderDto[], target: OrderStatus): ReactNode[] {
  const unprinted = orders.reduce((s, o) => s + o.itemCount - o.printedCount, 0);
  const printed = orders.reduce((s, o) => s + o.printedCount, 0);
  const out: ReactNode[] = [];
  if (orders.every((o) => o.kind === 'stock')) {
    if (target === 'ready' && unprinted > 0) out.push(`${products(unprinted)} por imprimir ${unprinted === 1 ? 'fica marcado como impresso' : 'ficam marcados como impressos'} e passa${unprinted === 1 ? '' : 'm'} a estar disponíve${unprinted === 1 ? 'l' : 'is'} para encomendas.`);
    return out;
  }
  if ((target === 'ready' || target === 'sold') && unprinted > 0) out.push(`${products(unprinted)} por imprimir ${unprinted === 1 ? 'fica marcado como impresso' : 'ficam marcados como impressos'}.`);
  if (target === 'pending' && printed > 0) out.push(`${products(printed)} já ${printed === 1 ? 'impresso volta' : 'impressos voltam'} a «por imprimir».`);
  if (target === 'sold') {
    out.push(
      <>
        Passa{orders.length === 1 ? '' : 'm'} para Vendas (total <b>{formatCents(orders.reduce((s, o) => s + o.totalCents, 0))}</b>).
      </>,
    );
  }
  return out;
}

/** Ações de estado/eliminação de uma encomenda, sempre com confirmação. */
export function useOrderActions(onDeleted?: () => void) {
  const [target, setTarget] = useState<{ action: Action; order: OrderDto } | null>(null);
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const apply = useApplyOrder();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [payment, setPayment] = useState<'' | 'paid' | 'unpaid'>('');
  const saleId = target?.action === 'sold' && target.order.inventoryFlow ? target.order.id : null;
  const preview = useQuery({ queryKey: ['sale-preview', saleId], queryFn: () => api.orders.salePreview(saleId!), enabled: !!saleId, staleTime: 0 });
  useEffect(() => {
    if (!saleId || !preview.data) return;
    setQuantities(initialStockQuantities(preview.data.items));
  }, [saleId, preview.data]);
  const invalidAllocation = !!saleId && (!preview.data || !validStockQuantities(preview.data.items, quantities));

  const mutation = useMutation({
    mutationFn: async ({ action, order }: { action: Action; order: OrderDto }) => {
      if (action === 'delete') return api.orders.remove(order.id);
      return api.orders.setStatus(order.id, action, saleId ? preview.data?.items.map((item) => ({ itemId: item.itemId, quantity: quantities[item.itemId]! })) : undefined, action === 'sold' ? payment === 'paid' : undefined);
    },
    onSuccess: async (updated, { action, order }) => {
      toast.success(action === 'delete' ? deletedLabel(order) : `${nameOf(order)} passou a ${label(action, order.kind)}.`);
      setTarget(null);
      if (action === 'delete') onDeleted?.();
      // A eliminada já não existe: não volta a ser pedida
      await (updated ? apply(updated, order.status) : invalidate(action === 'delete' ? order.id : undefined));
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      if (saleId) void preview.refetch();
    },
  });

  const o = target?.order;
  const action = target?.action;
  const dialog = (
    <ConfirmDialog
      open={!!target}
      title={action === 'delete' ? (o?.kind === 'stock' ? 'Eliminar stock?' : isSale(o!) ? 'Eliminar venda?' : 'Eliminar encomenda?') : o?.kind === 'stock' ? 'Mudar o estado do stock?' : 'Mudar o estado da encomenda?'}
      confirmLabel={action === 'delete' ? 'Eliminar' : action ? `Sim, passar a ${label(action, o?.kind)}` : ''}
      danger={action === 'delete'}
      busy={mutation.isPending}
      disabled={invalidAllocation || (action === 'sold' && !payment)}
      onClose={() => setTarget(null)}
      onConfirm={() => target && mutation.mutate(target)}
    >
      {o && action === 'delete' && o.kind === 'stock' && (
        <>
          O stock <b>{formatOrderNumber(o.number)}</b> e os seus produtos serão eliminados. Os produtos do catálogo não são afetados.
        </>
      )}
      {o && action === 'delete' && o.kind !== 'stock' && isSale(o) && (
        <>
          A venda <b>{formatOrderNumber(o.number)}</b> de <b>{o.customerName}</b> e os seus produtos serão eliminados. A venda sai de Vendas e dos
          indicadores. Os produtos do catálogo não são afetados.
        </>
      )}
      {o && action === 'delete' && o.kind !== 'stock' && !isSale(o) && (
        <>
          A encomenda <b>{formatOrderNumber(o.number)}</b> de <b>{o.customerName}</b> e os seus produtos serão eliminados. Os produtos do catálogo não são
          afetados.
        </>
      )}
      {o && action && action !== 'delete' && (
        <Stack spacing={1}>
          {o.kind === 'stock' ? (
            <span>
              Atenção: está a mudar o estado do stock <b>{formatOrderNumber(o.number)}</b> de <b>{label(o.status, 'stock')}</b> para <b>{label(action, 'stock')}</b>. Quer mesmo
              fazer isso?
            </span>
          ) : (
          <span>
            Atenção: está a mudar o estado da encomenda <b>{formatOrderNumber(o.number)}</b> de <b>{o.customerName}</b> de <b>{label(o.status)}</b> para{' '}
            <b>{label(action)}</b>. Quer mesmo fazer isso?
          </span>
          )}
          {!o.inventoryFlow && statusEffects([o], action).map((e, i) => (
            <span key={i}>{e}</span>
          ))}
          {action === 'sold' && (
            <RadioGroup aria-label="Pagamento da venda" value={payment} onChange={(e) => setPayment(e.target.value === 'paid' ? 'paid' : 'unpaid')}>
              <FormControlLabel value="paid" control={<Radio />} label="Já foi paga" />
              <FormControlLabel value="unpaid" control={<Radio />} label="Ainda falta pagamento" />
            </RadioGroup>
          )}
          {saleId && preview.isLoading && <span>A verificar o stock…</span>}
          {saleId && preview.error && <Alert severity="error">{errorMessage(preview.error)}</Alert>}
          {saleId && preview.data && (
            <>
              <span>A venda é definitiva. Indique quantas unidades vêm do stock; as restantes serão impressas diretamente e descontadas das bobinas.</span>
              {preview.data.items.map((item) => (
                <Stack key={item.itemId} spacing={0.5}>
                  <span><b>{item.productName}</b> · {item.quantity} un. · {item.available} disponíveis nesta cor</span>
                  <TextField type="number" label="Unidades do stock" size="small" value={quantities[item.itemId] ?? ''}
                    onChange={(e) => setQuantities((current) => ({ ...current, [item.itemId]: e.target.value === '' ? -1 : Number(e.target.value) }))}
                    slotProps={{ htmlInput: { min: 0, max: Math.min(item.quantity, item.available), step: 1 } }} />
                  <span>Impressas diretamente: {Math.max(0, item.quantity - (quantities[item.itemId] ?? 0))}</span>
                </Stack>
              ))}
              {invalidAllocation && <Alert severity="error">Verifique as quantidades e o stock disponível para cada cor.</Alert>}
              <SpoolShortageAlert lines={o.items.map((item) => ({ item, quantity: item.quantity - (quantities[item.id] ?? item.quantity) }))} />
            </>
          )}
        </Stack>
      )}
    </ConfirmDialog>
  );

  return { ask: (a: Action, order: OrderDto) => { setPayment(''); setTarget({ action: a, order }); }, dialog };
}

/** Itens de menu «Passar a …» para todos os estados exceto o atual. */
export function statusMenuItems(order: OrderDto, pick: (s: OrderStatus) => void) {
  const list: readonly OrderStatus[] = order.kind === 'stock' ? STOCK_STATUSES : ORDER_STATUSES;
  return list.filter((s) => order.status !== 'sold' && s !== order.status).map((s) => (
    <MenuItem key={s} onClick={() => pick(s)} sx={{ color: orderStatusColors[s].fg }}>
      {statusIcon(s, order.kind)} Passar a {label(s, order.kind)}
    </MenuItem>
  ));
}

/** Botão «Mudar estado» com a lista dos outros estados (página de detalhe). */
export function ChangeStatusButton({ order, ask }: { order: OrderDto; ask: (a: Action, o: OrderDto) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (order.status === 'sold') return null;
  return (
    <>
      <Button variant="outlined" endIcon={<KeyboardArrowDownRounded />} aria-haspopup="menu" onClick={(e) => setAnchor(e.currentTarget)}>
        Mudar estado
      </Button>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {statusMenuItems(order, (s) => {
          setAnchor(null);
          ask(s, order);
        })}
      </Menu>
    </>
  );
}
