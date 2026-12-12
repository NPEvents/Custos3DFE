import { FormControlLabel, Radio, RadioGroup } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import type { OrderDto, OrderItemDto } from '../../contract';
import { useApplyOrder } from '../../hooks/queries';
import { formatOrderNumber } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { SpoolShortageAlert } from './SpoolShortageAlert';

interface Pending {
  order: OrderDto;
  item: OrderItemDto;
  printed: boolean;
}

/**
 * Marcar um produto de uma encomenda como impresso / por imprimir, sempre com confirmação.
 * Quando o último produto fica impresso, a encomenda passa a «Pronta para venda» (backend).
 * Usado no detalhe/lista de encomendas e na vista «Por produto».
 */
export function usePrintedToggle() {
  const toast = useToast();
  const apply = useApplyOrder();
  const qc = useQueryClient();
  const [pending, setPending] = useState<Pending | null>(null);
  const [source, setSource] = useState<'new' | 'stock' | ''>('');

  const toggle = useMutation({
    mutationFn: ({ order, item, printed }: Pending) => api.orders.setItemPrinted(order.id, item.id, printed, source || undefined),
    onSuccess: async (updated, { order, printed }) => {
      setPending(null);
      await apply(updated, order.status);
      // A vista «Por produto» mostra o estado de cada linha: atualiza sempre
      await qc.invalidateQueries({ queryKey: ['orders', 'by-product'] });
      const isStock = order.kind === 'stock';
      if (updated.status === 'ready' && order.status !== 'ready') {
        toast.success(
          isStock
            ? `Todos os produtos impressos 🎉 O stock ${formatOrderNumber(updated.number)} está em stock.`
            : `Todos os produtos impressos 🎉 A encomenda ${formatOrderNumber(updated.number)} está pronta para venda.`,
        );
      } else {
        toast.success(printed ? 'Produto marcado como impresso.' : 'Produto marcado como por imprimir.');
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const ask = (order: OrderDto, item: OrderItemDto, printed: boolean) => {
    setSource('');
    setPending({ order, item, printed });
  };

  const p = pending;
  const isStock = p?.order.kind === 'stock';
  // É a última linha por imprimir? Então confirmar também deixa a encomenda pronta para venda
  const completesOrder = !!p && p.order.items.every((i) => i.id === p.item.id || i.printed);

  const dialog = (
    <ConfirmDialog
      open={!!p}
      title={p?.printed ? 'Marcar como impresso?' : 'Marcar como por imprimir?'}
      confirmLabel={p?.printed ? 'Sim, está impresso' : 'Sim, desmarcar'}
      busy={toggle.isPending}
      disabled={!!p?.printed && p.order.inventoryFlow && !source}
      onClose={() => setPending(null)}
      onConfirm={() => p && toggle.mutate(p)}
    >
      {p &&
        (p.printed ? (
          <>
            Confirma que <b>{p.item.quantity > 1 ? `${p.item.quantity}× ` : ''}«{p.item.productName}»</b> {isStock ? 'do stock' : 'da encomenda'}{' '}
            <b>{formatOrderNumber(p.order.number)}</b>
            {isStock ? '' : ` (${p.order.customerName})`} já foi impresso?
            {completesOrder && (
              <>
                {' '}
                É o último por imprimir: {isStock ? 'o stock passa logo a ' : 'a encomenda passa logo a '}
                <b>{isStock ? '«Em stock»' : '«Pronta para venda»'}</b>.
              </>
            )}
            {p.order.inventoryFlow && (
              <RadioGroup value={source} onChange={(e) => setSource(e.target.value === 'new' ? 'new' : 'stock')} aria-label="Origem das peças">
                <FormControlLabel value="new" control={<Radio />} label="Acabei de imprimir: adicionar ao stock e descontar bobinas" />
                <FormControlLabel value="stock" control={<Radio />} label="Já estão no stock: não adicionar nem descontar bobinas" />
              </RadioGroup>
            )}
            {source === 'new' && <SpoolShortageAlert lines={[{ item: p.item, quantity: p.item.quantity }]} />}
          </>
        ) : (
          <>
            <b>«{p.item.productName}»</b> volta a ficar por imprimir.
            {p.order.inventoryFlow && ' As peças já existentes continuam no stock e o filamento não é devolvido.'}
            {p.order.status === 'ready' && (isStock ? ' O stock volta a «Em impressão».' : ' A encomenda deixa de estar pronta para venda e volta a «Em impressão».')}
          </>
        ))}
    </ConfirmDialog>
  );

  return { ask, dialog, busyItemId: toggle.isPending ? (toggle.variables?.item.id ?? null) : null };
}
