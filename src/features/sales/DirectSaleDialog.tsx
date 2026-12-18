import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import {
  CONTACT_SOURCE_LABELS,
  CONTACT_SOURCES,
  directSaleInputSchema,
  saleUpdateInputSchema,
  stockColorsOf,
  type ContactSource,
  type OrderDto,
  type StockColor,
  type StockItemDto,
} from '../../contract';
import { DateField } from '../../components/DateField';
import { useToast } from '../../components/toast';
import { useInvalidateOrders } from '../../hooks/queries';
import { centsToInputText, eurosTextToCents, formatCents, todayYmd } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { StockColors } from '../stock/StockColors';
import { StockSearch } from '../stock/StockSearch';
import { OrderCostsField, orderCostQty, orderCostUnitCents, quantityText, type OrderCostLine } from '../orders/OrderCostsField';

/** Linha da venda: já vendida (`itemId`) ou nova, tirada de um produto em stock (`stock`). */
type Line = {
  key: string;
  name: string;
  colors: StockColor[];
  quantity: string;
  price: string;
  itemId?: string;
  /** Unidades já vendidas nesta linha (edição). */
  soldQuantity?: number;
  stock?: StockItemDto;
  /** Notas/observações deste produto na venda. */
  notes: string;
};

const saleLines = (sale: OrderDto): Line[] =>
  sale.items.map((item) => ({
    key: item.id,
    itemId: item.id,
    name: item.productName,
    colors: item.stockColors ?? stockColorsOf(item.filaments),
    quantity: String(item.quantity),
    price: centsToInputText(item.unitPriceCents),
    soldQuantity: item.quantity,
    notes: item.notes ?? '',
  }));

/** Nova venda a partir do stock ou, com `sale`, edição de uma venda (trocar produtos, quantidades e preços). */
export function DirectSaleDialog({ onClose, sale }: { onClose: () => void; sale?: OrderDto }) {
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const editing = !!sale;
  const [customerName, setCustomerName] = useState(sale?.customerName ?? '');
  const [contactSource, setContactSource] = useState<ContactSource>(sale?.contactSource ?? 'in_person');
  const [date, setDate] = useState(sale?.orderDate ?? todayYmd());
  const [lines, setLines] = useState<Line[]>(() => (sale ? saleLines(sale) : []));
  const [costLines, setCostLines] = useState<OrderCostLine[]>(() => (sale?.costs ?? []).map((c) => ({ ...c, quantity: quantityText(c.quantity) })));
  const [error, setError] = useState('');
  const [payment, setPayment] = useState<'' | 'paid' | 'unpaid'>('');
  const save = useMutation({
    mutationFn: (send: () => Promise<OrderDto>) => send(),
    onSuccess: async () => {
      await invalidate();
      toast.success(editing ? 'Venda atualizada e stock acertado.' : 'Venda registada e stock atualizado.');
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const update = (key: string, change: Partial<Line>) => setLines((current) => current.map((line) => (line.key === key ? { ...line, ...change } : line)));
  const submit = () => {
    if (!sale && !payment) {
      setError('Indique se a venda já foi paga.');
      return;
    }
    const items = lines.map((line) => ({
      ...(line.itemId ? { id: line.itemId } : { stockItemId: line.stock!.id }),
      quantity: Number(line.quantity),
      unitPriceCents: eurosTextToCents(line.price),
      notes: line.notes.trim() || null,
    }));
    const costs = costLines.map((c) => ({ costId: c.costId, quantity: orderCostQty(c), unitCostCents: orderCostUnitCents(c) }));
    if (costLines.some((c) => orderCostQty(c) <= 0 || !Number.isFinite(orderCostUnitCents(c)) || orderCostUnitCents(c) < 0)) {
      setError('Indique uma quantidade e um preço unitário válidos em cada custo adicional.');
      return;
    }
    const base = { customerName, contactSource, orderDate: date, notes: sale?.notes ?? undefined, costs, items };
    if (lines.some((line) => line.stock && Number(line.quantity) > line.stock.quantity)) {
      setError('A quantidade não pode exceder o stock disponível.');
      return;
    }
    const fail = (issues: Array<{ message: string }>) => setError(issues[0]?.message ?? 'Verifique os dados da venda.');
    if (sale) {
      const result = saleUpdateInputSchema.safeParse(base);
      if (!result.success) return fail(result.error.issues);
      setError('');
      save.mutate(() => api.updateSale(sale.id, result.data));
    } else {
      const result = directSaleInputSchema.safeParse({ ...base, paid: payment === 'paid' });
      if (!result.success) return fail(result.error.issues);
      setError('');
      save.mutate(() => api.createSale(result.data));
    }
  };
  const prices = lines.map((line) => eurosTextToCents(line.price));
  const total =
    lines.length && lines.every((line, i) => Number.isInteger(Number(line.quantity)) && Number(line.quantity) > 0 && prices[i] !== null && Number.isFinite(prices[i]) && prices[i]! >= 0)
      ? lines.reduce((sum, line, i) => sum + Number(line.quantity) * prices[i]!, 0)
      : null;
  const title = editing ? `Editar venda #${String(sale.number).padStart(4, '0')}` : 'Nova venda';

  return (
    <Dialog open onClose={save.isPending ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="direct-sale-title">
      <DialogTitle id="direct-sale-title">{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">
            {editing
              ? 'Os produtos que saem da venda (ou unidades a menos) voltam ao stock; os novos (ou unidades a mais) saem do stock.'
              : 'A venda retira as unidades escolhidas do stock. Depois pode eliminá-la se for preciso.'}
          </Typography>
          {!editing && (
            <>
              <Typography variant="body2">A venda já foi paga?</Typography>
              <RadioGroup aria-label="Pagamento da venda" value={payment} onChange={(e) => setPayment(e.target.value === 'paid' ? 'paid' : 'unpaid')}>
                <FormControlLabel value="paid" control={<Radio />} label="Já foi paga" />
                <FormControlLabel value="unpaid" control={<Radio />} label="Ainda falta pagamento" />
              </RadioGroup>
            </>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Cliente" value={customerName} onChange={(e) => setCustomerName(e.target.value)} fullWidth />
          <TextField
            select
            label="Fonte de contacto"
            value={contactSource}
            onChange={(e) => {
              const value = CONTACT_SOURCES.find((source) => source === e.target.value);
              if (value) setContactSource(value);
            }}
          >
            {CONTACT_SOURCES.map((source) => (
              <MenuItem key={source} value={source}>
                {CONTACT_SOURCE_LABELS[source]}
              </MenuItem>
            ))}
          </TextField>
          <Box>
            <Typography variant="caption">Data da encomenda</Typography>
            <DateField aria-label="Data da encomenda" value={date} onChange={setDate} />
          </Box>
          <StockSearch
            reserved={(id) => lines.find((line) => line.stock?.id === id)?.stock?.quantity ?? 0}
            onSelect={(stock) =>
              setLines((current) => [
                ...current,
                { key: `stock-${stock.id}`, name: stock.productName, colors: stock.colors, stock, quantity: '1', price: centsToInputText(stock.priceCents), notes: '' },
              ])
            }
          />
          {lines.map((line) => (
            <Box key={line.key} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box>
                  <Typography sx={{ fontWeight: 600 }}>{line.name}</Typography>
                  <StockColors colors={line.colors} />
                  <Typography variant="caption" sx={{ display: 'block' }}>
                    {line.stock
                      ? `${line.stock.quantity} disponíveis · custo ${formatCents(line.stock.unitCostCents)}/un.`
                      : `Vendido: ${line.soldQuantity} un. · unidades a mais saem do stock`}
                  </Typography>
                </Box>
                <IconButton aria-label={`Remover ${line.name}`} onClick={() => setLines((current) => current.filter((entry) => entry.key !== line.key))}>
                  <DeleteOutlineRounded />
                </IconButton>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <TextField
                  label="Quantidade"
                  type="number"
                  value={line.quantity}
                  onChange={(e) => update(line.key, { quantity: e.target.value })}
                  slotProps={{ htmlInput: { min: 1, max: line.stock?.quantity, step: 1 } }}
                />
                <TextField
                  label="Preço por unidade (€)"
                  value={line.price}
                  onChange={(e) => update(line.key, { price: e.target.value })}
                  slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                />
              </Stack>
              <TextField
                label="Notas do produto (opcional)"
                placeholder="Ex.: gravar nome, embalagem para presente…"
                multiline
                minRows={1}
                fullWidth
                value={line.notes}
                onChange={(e) => update(line.key, { notes: e.target.value })}
                slotProps={{ htmlInput: { maxLength: 2000 } }}
                sx={{ mt: 1 }}
              />
            </Box>
          ))}
          <Typography sx={{ fontWeight: 600 }}>Total: {total === null ? '—' : formatCents(total)}</Typography>
          <Box>
            <Typography variant="subtitle2" sx={{ display: 'block', mb: 1 }}>
              Custos adicionais
            </Typography>
            <OrderCostsField value={costLines} onChange={setCostLines} />
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={save.isPending}>
          Cancelar
        </Button>
        <Button variant="contained" onClick={submit} disabled={save.isPending}>
          {save.isPending ? 'A guardar…' : editing ? 'Guardar alterações' : 'Registar venda'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
