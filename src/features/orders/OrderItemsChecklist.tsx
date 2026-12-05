import { Box, Checkbox, CircularProgress, Divider, FormControlLabel, Radio, RadioGroup, Stack, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ColorDot } from '../../components/color';
import { ProductImage } from '../../components/ProductImage';
import { useToast } from '../../components/toast';
import { formatOrderNumber, formatCents, formatDateTime, formatGrams } from '../../lib/format';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import type { OrderDto, OrderItemDto } from '../../contract';
import { useApplyOrder } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { StockColors } from '../stock/StockColors';

/**
 * Produtos da encomenda com um check rápido «impresso».
 *  1. Clicar no check abre sempre um modal de confirmação.
 *  2. Quando o último produto fica impresso, a encomenda passa logo a «Pronta para venda» (backend).
 */
export function OrderItemsChecklist({ order, dense }: { order: OrderDto; dense?: boolean }) {
  const toast = useToast();
  const apply = useApplyOrder();
  const [pending, setPending] = useState<{ item: OrderItemDto; printed: boolean } | null>(null);
  const [source, setSource] = useState<'new' | 'stock' | ''>('');
  const locked = order.status === 'sold';
  const isStock = order.kind === 'stock';

  const toggle = useMutation({
    mutationFn: ({ item, printed }: { item: OrderItemDto; printed: boolean }) => api.orders.setItemPrinted(order.id, item.id, printed, source || undefined),
    onSuccess: async (updated, { printed }) => {
      setPending(null);
      await apply(updated, order.status);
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

  // É a última linha por imprimir? Então confirmar também deixa a encomenda pronta para venda
  const completesOrder = (item: OrderItemDto) => order.items.every((i) => i.id === item.id || i.printed);

  return (
    <>
      <Stack divider={<Divider />}>
        {order.items.map((item) => {
          const busy = toggle.isPending && toggle.variables?.item.id === item.id;
          const discount = item.catalogPriceCents !== null && item.unitPriceCents !== item.catalogPriceCents;
          return (
            <Stack key={item.id} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: dense ? 0.75 : 1.25 }}>
              <Tooltip
                title={
                  locked
                    ? 'Encomenda vendida'
                    : isStock && item.printed
                      ? 'Já está em «Produtos em stock» (ajuste lá a quantidade)'
                      : item.printed
                        ? 'Marcar como por imprimir'
                        : 'Marcar como impresso'
                }
              >
                <span>
                  {busy ? (
                    <Box sx={{ width: 42, display: 'grid', placeItems: 'center' }}>
                      <CircularProgress size={20} />
                    </Box>
                  ) : (
                    <Checkbox
                      checked={item.printed}
                      disabled={locked || (isStock && item.printed)}
                      onChange={() => { setSource(''); setPending({ item, printed: !item.printed }); }}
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
                  {item.stockItemId ? (
                    <Box component="span" sx={{ color: tokens.success, fontWeight: 500 }}>
                      <Inventory2Outlined sx={{ fontSize: 13, verticalAlign: '-2px', mr: 0.5 }} />
                      Do stock
                    </Box>
                  ) : item.printed && item.printedAt ? (
                    `Impresso em ${formatDateTime(item.printedAt)}`
                  ) : (
                    'Por imprimir'
                  )}
                  {isStock && item.printed && ' · em «Produtos em stock»'}
                </Typography>
                {item.stockColors && item.stockColors.length > 0 && <StockColors colors={item.stockColors} />}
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
                {item.filaments && item.filaments.length > 0 && (
                  <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 1.25, rowGap: 0.25, alignItems: 'center' }} aria-label="Bobinas usadas">
                    {item.filaments.flatMap((f, i) =>
                      f.spools.map((s) => (
                        <Stack key={`${i}-${s.spoolId}`} direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <ColorDot hex={s.colorHex} size={10} />
                          <Typography variant="caption" noWrap>
                            {s.name} · {formatGrams(s.grams)}
                          </Typography>
                        </Stack>
                      )),
                    )}
                  </Stack>
                )}
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                {isStock ? (
                  <>
                    <Typography variant="body2" className="tabular" sx={{ fontWeight: 500 }}>
                      {formatCents(item.unitCostCents * item.quantity)}
                    </Typography>
                    <Typography variant="caption" className="tabular" component="div">
                      custo{item.quantity > 1 ? ` · ${formatCents(item.unitCostCents)}/un.` : ''}
                    </Typography>
                  </>
                ) : (
                <>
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
                </>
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
        disabled={!!pending?.printed && order.inventoryFlow && !source}
        onClose={() => setPending(null)}
        onConfirm={() => pending && toggle.mutate(pending)}
      >
        {pending &&
          (pending.printed ? (
            <>
              Confirma que <b>{pending.item.quantity > 1 ? `${pending.item.quantity}× ` : ''}«{pending.item.productName}»</b> {isStock ? 'do stock' : 'da encomenda'}{' '}
              <b>{formatOrderNumber(order.number)}</b>
              {isStock ? '' : ` (${order.customerName})`} já foi impresso?
              {completesOrder(pending.item) && (
                <>
                  {' '}
                  É o último por imprimir: {isStock ? 'o stock passa logo a ' : 'a encomenda passa logo a '}
                  <b>{isStock ? '«Em stock»' : '«Pronta para venda»'}</b>.
                </>
              )}
              {order.inventoryFlow && (
                <RadioGroup value={source} onChange={(e) => setSource(e.target.value === 'new' ? 'new' : 'stock')} aria-label="Origem das peças">
                  <FormControlLabel value="new" control={<Radio />} label="Acabei de imprimir: adicionar ao stock e descontar bobinas" />
                  <FormControlLabel value="stock" control={<Radio />} label="Já estão no stock: não adicionar nem descontar bobinas" />
                </RadioGroup>
              )}
            </>
          ) : (
            <>
              <b>«{pending.item.productName}»</b> volta a ficar por imprimir.
              {order.inventoryFlow && ' As peças já existentes continuam no stock e o filamento não é devolvido.'}
              {order.status === 'ready' && (isStock ? ' O stock volta a «Em impressão».' : ' A encomenda deixa de estar pronta para venda e volta a «Em impressão».')}
            </>
          ))}
      </ConfirmDialog>

    </>
  );
}
