import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import { Button, Menu, MenuItem, Stack } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { orderStatusColors, statusIcon } from '../../components/orderStatus';
import { useToast } from '../../components/toast';
import { ORDER_STATUSES, STOCK_STATUSES, statusLabel, type OrderDto, type OrderKind, type OrderStatus } from '../../contract';
import { formatCents, formatOrderNumber } from '../../lib/format';
import { useApplyOrder, useInvalidateOrders } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';

type Action = OrderStatus | 'delete';

const label = (s: OrderStatus, kind: OrderKind = 'order') => `«${statusLabel(s, kind)}»`;
const nameOf = (o: OrderDto) => `${o.kind === 'stock' ? 'O stock' : 'A encomenda'} ${formatOrderNumber(o.number)}`;
const products = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

/**
 * O que acontece além da mudança de estado (as mesmas regras da API): pronta/vendida marcam os
 * produtos como impressos, «por imprimir» desmarca-os, e vendida entra/sai de Vendas.
 */
export function statusEffects(orders: OrderDto[], target: OrderStatus): ReactNode[] {
  const unprinted = orders.reduce((s, o) => s + o.itemCount - o.printedCount, 0);
  const printed = orders.reduce((s, o) => s + o.printedCount, 0);
  const fromSold = orders.filter((o) => o.status === 'sold').length;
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
  } else if (fromSold > 0) {
    out.push(fromSold === orders.length && orders.length === 1 ? 'Sai das Vendas e volta às Encomendas.' : `${fromSold === 1 ? '1 vendida sai' : `${fromSold} vendidas saem`} das Vendas e volta${fromSold === 1 ? '' : 'm'} às Encomendas.`);
  }
  return out;
}

/** Ações de estado/eliminação de uma encomenda, sempre com confirmação. Qualquer estado pode passar a qualquer outro. */
export function useOrderActions(onDeleted?: () => void) {
  const [target, setTarget] = useState<{ action: Action; order: OrderDto } | null>(null);
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const apply = useApplyOrder();

  const mutation = useMutation({
    mutationFn: async ({ action, order }: { action: Action; order: OrderDto }) => {
      if (action === 'delete') return api.orders.remove(order.id);
      return api.orders.setStatus(order.id, action);
    },
    onSuccess: async (updated, { action, order }) => {
      toast.success(action === 'delete' ? (order.kind === 'stock' ? 'Stock eliminado.' : 'Encomenda eliminada.') : `${nameOf(order)} passou a ${label(action, order.kind)}.`);
      setTarget(null);
      if (action === 'delete') onDeleted?.();
      // A eliminada já não existe: não volta a ser pedida
      await (updated ? apply(updated, order.status) : invalidate(action === 'delete' ? order.id : undefined));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const o = target?.order;
  const action = target?.action;
  const dialog = (
    <ConfirmDialog
      open={!!target}
      title={action === 'delete' ? (o?.kind === 'stock' ? 'Eliminar stock?' : 'Eliminar encomenda?') : o?.kind === 'stock' ? 'Mudar o estado do stock?' : 'Mudar o estado da encomenda?'}
      confirmLabel={action === 'delete' ? 'Eliminar' : action ? `Sim, passar a ${label(action, o?.kind)}` : ''}
      danger={action === 'delete'}
      busy={mutation.isPending}
      onClose={() => setTarget(null)}
      onConfirm={() => target && mutation.mutate(target)}
    >
      {o && action === 'delete' && o.kind === 'stock' && (
        <>
          O stock <b>{formatOrderNumber(o.number)}</b> e os seus produtos serão eliminados. O filamento gasto volta às bobinas. Os produtos do catálogo não são afetados.
        </>
      )}
      {o && action === 'delete' && o.kind !== 'stock' && (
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
          {statusEffects([o], action).map((e, i) => (
            <span key={i}>{e}</span>
          ))}
        </Stack>
      )}
    </ConfirmDialog>
  );

  return { ask: (a: Action, order: OrderDto) => setTarget({ action: a, order }), dialog };
}

/** Itens de menu «Passar a …» para todos os estados exceto o atual. */
export function statusMenuItems(order: OrderDto, pick: (s: OrderStatus) => void) {
  const list: readonly OrderStatus[] = order.kind === 'stock' ? STOCK_STATUSES : ORDER_STATUSES;
  return list.filter((s) => s !== order.status).map((s) => (
    <MenuItem key={s} onClick={() => pick(s)} sx={{ color: orderStatusColors[s].fg }}>
      {statusIcon(s, order.kind)} Passar a {label(s, order.kind)}
    </MenuItem>
  ));
}

/** Botão «Mudar estado» com a lista dos outros estados (página de detalhe). */
export function ChangeStatusButton({ order, ask }: { order: OrderDto; ask: (a: Action, o: OrderDto) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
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
