import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { Box, Button, Checkbox, CircularProgress, Divider, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ColorDot } from '../../components/color';
import { ProductImage } from '../../components/ProductImage';
import { useToast } from '../../components/toast';
import { formatCents, formatDateTime, formatGrams } from '../../lib/format';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import type { OrderDto } from '../../contract';
import { useApplyOrder } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { StockColors } from '../stock/StockColors';
import { usePrintedToggle } from './usePrintedToggle';

/**
 * Produtos da encomenda com um check rápido «impresso».
 *  1. Clicar no check abre sempre um modal de confirmação.
 *  2. Quando o último produto fica impresso, a encomenda passa logo a «Pronta para venda» (backend).
 */
export function OrderItemsChecklist({ order, dense }: { order: OrderDto; dense?: boolean }) {
  const { ask, dialog, busyItemId } = usePrintedToggle();
  const toast = useToast();
  const apply = useApplyOrder();
  const [editing, setEditing] = useState<{ itemId: string; value: string } | null>(null);
  const saveNotes = useMutation({
    mutationFn: ({ orderId, itemId, notes }: { orderId: string; itemId: string; notes: string | null }) => api.orders.setItemNotes(orderId, itemId, notes),
    onSuccess: async (updated) => {
      setEditing(null);
      await apply(updated, order.status);
      toast.success('Notas do produto guardadas.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const locked = order.status === 'sold';
  const isStock = order.kind === 'stock';

  return (
    <>
      <Stack divider={<Divider />}>
        {order.items.map((item) => {
          const busy = busyItemId === item.id;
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
                      onChange={() => ask(order, item, !item.printed)}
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
                <Typography variant="caption" component="div" noWrap sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                  <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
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
                  </Box>
                </Typography>
                {((!!item.stockColors && item.stockColors.length > 0) || !!item.notes) && (
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', alignItems: 'center', rowGap: 0.25, mt: 0.25 }}>
                    {item.stockColors && item.stockColors.length > 0 && <StockColors colors={item.stockColors} />}
                    {item.notes && (
                      <Tooltip title={item.notes}>
                        <Typography
                          variant="caption"
                          component="span"
                          data-item-notes
                          sx={{
                            display: 'inline-block',
                            maxWidth: '100%',
                            px: 0.75,
                            py: 0.125,
                            borderRadius: 1,
                            bgcolor: tokens.primarySoft,
                            color: 'text.secondary',
                            border: `1px dashed ${tokens.border}`,
                            fontStyle: 'italic',
                            lineHeight: 1.35,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            verticalAlign: 'middle',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {item.notes}
                        </Typography>
                      </Tooltip>
                    )}
                  </Stack>
                )}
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
                {editing?.itemId === item.id ? (
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start', mt: 0.5, maxWidth: 520 }}>
                    <TextField
                      size="small"
                      fullWidth
                      multiline
                      minRows={1}
                      autoFocus
                      label={`Notas de ${item.productName}`}
                      value={editing.value}
                      disabled={saveNotes.isPending}
                      onChange={(e) => setEditing({ itemId: item.id, value: e.target.value })}
                      slotProps={{ htmlInput: { maxLength: 2000 } }}
                      sx={{ '& .MuiInputBase-input': { fontSize: '0.8125rem' } }}
                    />
                    <IconButton
                      size="small"
                      color="primary"
                      aria-label="Guardar notas do produto"
                      disabled={saveNotes.isPending}
                      onClick={() => saveNotes.mutate({ orderId: order.id, itemId: item.id, notes: editing.value.trim() || null })}
                    >
                      <CheckRounded fontSize="small" />
                    </IconButton>
                    <IconButton size="small" aria-label="Cancelar edição das notas" disabled={saveNotes.isPending} onClick={() => setEditing(null)}>
                      <CloseRounded fontSize="small" />
                    </IconButton>
                  </Stack>
                ) : !locked ? (
                  <Button
                    size="small"
                    variant="text"
                    startIcon={<EditOutlined sx={{ fontSize: 14 }} />}
                    aria-label={item.notes ? `Editar notas de ${item.productName}` : `Adicionar notas a ${item.productName}`}
                    onClick={() => setEditing({ itemId: item.id, value: item.notes ?? '' })}
                    sx={{ ml: -0.5, minWidth: 0, px: 0.75, py: 0, fontSize: '0.75rem', verticalAlign: 'baseline', textTransform: 'none' }}
                  >
                    {item.notes ? 'Editar notas' : 'Adicionar notas'}
                  </Button>
                ) : null}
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

      {dialog}

    </>
  );
}
