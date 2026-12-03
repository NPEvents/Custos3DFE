import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import type { OrderDto, OrderStatus } from '../../contract';
import { formatCents, formatOrderNumber } from '../../lib/format';
import { useApplyOrder, useInvalidateOrders } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';

type Action = 'start' | 'sell' | 'unsell' | 'ready' | 'reopen' | 'delete';

const config: Record<Action, { title: string; confirm: string; danger?: boolean; done: string; status?: OrderStatus }> = {
  start: { title: 'Pôr em impressão?', confirm: 'Sim, está a imprimir', done: 'Encomenda em impressão.', status: 'printing' },
  sell: { title: 'Marcar como vendida?', confirm: 'Sim, foi vendida', done: 'Venda registada. A encomenda passou para Vendas.', status: 'sold' },
  unsell: { title: 'Anular a venda?', confirm: 'Anular venda', danger: true, done: 'Venda anulada. A encomenda voltou a «Pronta para venda».', status: 'ready' },
  ready: { title: 'Marcar como pronta para venda?', confirm: 'Sim, está pronta', done: 'Encomenda pronta para venda.', status: 'ready' },
  reopen: { title: 'Reabrir a encomenda?', confirm: 'Reabrir', done: 'Encomenda reaberta.', status: 'printing' },
  delete: { title: 'Eliminar encomenda?', confirm: 'Eliminar', danger: true, done: 'Encomenda eliminada.' },
};

/** Ações de estado/eliminação de uma encomenda, sempre com confirmação. */
export function useOrderActions(onDeleted?: () => void) {
  const [target, setTarget] = useState<{ action: Action; order: OrderDto } | null>(null);
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const apply = useApplyOrder();

  const mutation = useMutation({
    mutationFn: async ({ action, order }: { action: Action; order: OrderDto }) => {
      if (action === 'delete') return api.orders.remove(order.id);
      return api.orders.setStatus(order.id, config[action].status!);
    },
    onSuccess: async (updated, { action, order }) => {
      toast.success(config[action].done);
      setTarget(null);
      if (action === 'delete') onDeleted?.();
      await (updated ? apply(updated, order.status) : invalidate());
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const c = target ? config[target.action] : null;
  const o = target?.order;
  const body =
    target && o
      ? {
          start: (
            <>
              A encomenda <b>{formatOrderNumber(o.number)}</b> de <b>{o.customerName}</b> passa a «Em impressão».
            </>
          ),
          sell: (
            <>
              A encomenda <b>{formatOrderNumber(o.number)}</b> de <b>{o.customerName}</b> ({formatCents(o.totalCents)}) foi vendida? Deixa de aparecer em
              Encomendas e passa para Vendas.
            </>
          ),
          unsell: (
            <>
              A encomenda <b>{formatOrderNumber(o.number)}</b> sai das Vendas e volta a Encomendas como «Pronta para venda».
            </>
          ),
          ready: (
            <>
              Todos os produtos da encomenda <b>{formatOrderNumber(o.number)}</b> estão impressos. Esta encomenda foi finalizada e está pronta para a venda.
              Confirmas?
            </>
          ),
          reopen: (
            <>
              A encomenda <b>{formatOrderNumber(o.number)}</b> deixa de estar pronta para venda e volta a «Em impressão».
            </>
          ),
          delete: (
            <>
              A encomenda <b>{formatOrderNumber(o.number)}</b> de <b>{o.customerName}</b> e os seus produtos serão eliminados. Os produtos do catálogo não são
              afetados.
            </>
          ),
        }[target.action]
      : null;

  const dialog = (
    <ConfirmDialog
      open={!!target}
      title={c?.title ?? ''}
      confirmLabel={c?.confirm ?? ''}
      danger={c?.danger}
      busy={mutation.isPending}
      onClose={() => setTarget(null)}
      onConfirm={() => target && mutation.mutate(target)}
    >
      {body}
    </ConfirmDialog>
  );

  return { ask: (action: Action, order: OrderDto) => setTarget({ action, order }), dialog };
}
