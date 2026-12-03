import { Box, Checkbox, CircularProgress, Divider, Stack, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ProductImage } from '../../components/ProductImage';
import { useToast } from '../../components/toast';
import { formatOrderNumber, formatCents, formatDateTime } from '../../lib/format';
import type { OrderDto, OrderItemDto } from '../../contract';
import { useApplyOrder } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';

/**
 * Produtos da encomenda com um check rápido «impresso».
 *  1. Clicar no check abre sempre um modal de confirmação.
 *  2. Quando o último produto fica impresso, abre outro modal: «encomenda finalizada e pronta
 *     para venda — confirmas?». Se confirmar, a encomenda passa a «Pronta para venda».
 */
export function OrderItemsChecklist({ order, dense }: { order: OrderDto; dense?: boolean }) {
  const toast = useToast();
  const apply = useApplyOrder();
  const [pending, setPending] = useState<{ item: OrderItemDto; printed: boolean } | null>(null);
  const [finishFor, setFinishFor] = useState<OrderDto | null>(null);
  const locked = order.status === 'sold';

  const toggle = useMutation({
    mutationFn: ({ item, printed }: { item: OrderItemDto; printed: boolean }) => api.orders.setItemPrinted(order.id, item.id, printed),
    onSuccess: async (updated, { printed }) => {
      setPending(null);
      await apply(updated, order.status);
      if (printed && updated.itemCount > 0 && updated.printedCount === updated.itemCount && updated.status !== 'ready') {
        setFinishFor(updated);
      } else {
        toast.success(printed ? 'Produto marcado como impresso.' : 'Produto marcado como por imprimir.');
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const finish = useMutation({
    mutationFn: (id: string) => api.orders.setStatus(id, 'ready'),
    onSuccess: async (updated) => {
      setFinishFor(null);
      toast.success('Encomenda pronta para venda.');
      await apply(updated, order.status);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <Stack divider={<Divider />}>
        {order.items.map((item) => {
          const busy = toggle.isPending && toggle.variables?.item.id === item.id;
          const discount = item.catalogPriceCents !== null && item.unitPriceCents !== item.catalogPriceCents;
          return (
            <Stack key={item.id} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: dense ? 0.75 : 1.25 }}>
              <Tooltip title={locked ? 'Encomenda vendida' : item.printed ? 'Marcar como por imprimir' : 'Marcar como impresso'}>
                <span>
                  {busy ? (
                    <Box sx={{ width: 42, display: 'grid', placeItems: 'center' }}>
                      <CircularProgress size={20} />
                    </Box>
                  ) : (
                    <Checkbox
                      checked={item.printed}
                      disabled={locked}
                      onChange={() => setPending({ item, printed: !item.printed })}
                      slotProps={{ input: { 'aria-label': `${item.productName}: ${item.printed ? 'impresso' : 'por imprimir'}` } }}
                      sx={{ '&.Mui-checked': { color: tokens.success } }}
                    />
                  )}
                </span>
              </Tooltip>
              <ProductImage url={item.productImageUrl} alt={item.productName} size={dense ? 32 : 40} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 500, textDecoration: item.printed ? 'line-through' : 'none', color: item.printed ? 'text.secondary' : 'text.primary' }}
                  noWrap
                >
                  {item.quantity > 1 && (
                    <Box component="span" className="tabular" sx={{ fontWeight: 600, mr: 0.75, color: 'text.primary' }}>
                      {item.quantity}×
                    </Box>
                  )}
                  {item.productName}
                </Typography>
                <Typography variant="caption" component="div" noWrap>
                  {item.printed && item.printedAt ? `Impresso em ${formatDateTime(item.printedAt)}` : 'Por imprimir'}
                </Typography>
                {item.extras.length > 0 && (
                  <Typography variant="caption" component="div" sx={{ overflowWrap: 'anywhere' }}>
                    {[
                      { label: 'Com', list: item.extras.filter((e) => e.included) },
                      { label: 'Sem', list: item.extras.filter((e) => !e.included) },
                    ]
                      .filter((g) => g.list.length > 0)
                      .map((g) => `${g.label}: ${g.list.map((e) => e.name).join(', ')}`)
                      .join(' · ')}
                  </Typography>
                )}
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                <Typography variant="body2" className="tabular" sx={{ fontWeight: 500 }}>
                  {formatCents(item.lineTotalCents)}
                </Typography>
                {(item.quantity > 1 || discount) && (
                  <Typography variant="caption" className="tabular" component="div">
                    {item.quantity > 1 && `${formatCents(item.unitPriceCents)}/un.`}
                    {discount && (
                      <Box component="span" sx={{ ml: 0.75, textDecoration: 'line-through' }}>
                        {formatCents(item.catalogPriceCents)}
                      </Box>
                    )}
                  </Typography>
                )}
              </Box>
            </Stack>
          );
        })}
      </Stack>

      <ConfirmDialog
        open={!!pending}
        title={pending?.printed ? 'Marcar como impresso?' : 'Marcar como por imprimir?'}
        confirmLabel={pending?.printed ? 'Sim, está impresso' : 'Sim, desmarcar'}
        busy={toggle.isPending}
        onClose={() => setPending(null)}
        onConfirm={() => pending && toggle.mutate(pending)}
      >
        {pending &&
          (pending.printed ? (
            <>
              Confirma que <b>{pending.item.quantity > 1 ? `${pending.item.quantity}× ` : ''}«{pending.item.productName}»</b> da encomenda{' '}
              <b>{formatOrderNumber(order.number)}</b> ({order.customerName}) já foi impresso?
            </>
          ) : (
            <>
              <b>«{pending.item.productName}»</b> volta a ficar por imprimir.
              {order.status === 'ready' && ' A encomenda deixa de estar pronta para venda e volta a «Em impressão».'}
            </>
          ))}
      </ConfirmDialog>

      <ConfirmDialog
        open={!!finishFor}
        title="Encomenda finalizada 🎉"
        confirmLabel="Sim, está pronta para venda"
        busy={finish.isPending}
        onClose={() => {
          setFinishFor(null);
          toast.info('Todos os produtos impressos. Pode marcar a encomenda como pronta mais tarde.');
        }}
        onConfirm={() => finishFor && finish.mutate(finishFor.id)}
      >
        {finishFor && (
          <>
            Todos os produtos da encomenda <b>{formatOrderNumber(finishFor.number)}</b> ({finishFor.customerName}) estão impressos. Esta encomenda foi
            finalizada e está pronta para a venda. Confirmas?
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
