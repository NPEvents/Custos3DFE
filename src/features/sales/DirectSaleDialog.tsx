import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { CONTACT_SOURCE_LABELS, CONTACT_SOURCES, directSaleInputSchema, type ContactSource, type StockItemDto } from '../../contract';
import { DateField } from '../../components/DateField';
import { useToast } from '../../components/toast';
import { useInvalidateOrders } from '../../hooks/queries';
import { centsToInputText, eurosTextToCents, formatCents, todayYmd } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { StockColors } from '../stock/StockColors';
import { StockSearch } from '../stock/StockSearch';

type Line = { stock: StockItemDto; quantity: string; price: string };

export function DirectSaleDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const [customerName, setCustomerName] = useState('');
  const [contactSource, setContactSource] = useState<ContactSource>('in_person');
  const [date, setDate] = useState(todayYmd());
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState<'' | 'paid' | 'unpaid'>('');
  const sale = useMutation({
    mutationFn: api.createSale,
    onSuccess: async () => {
      await invalidate();
      toast.success('Venda registada e stock atualizado.');
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });
  const update = (id: string, change: Partial<Line>) =>
    setLines((current) => current.map((line) => line.stock.id === id ? { ...line, ...change } : line));
  const submit = () => {
    if (!payment) {
      setError('Indique se a venda já foi paga.');
      return;
    }
    const result = directSaleInputSchema.safeParse({
      customerName,
      contactSource,
      orderDate: date,
      paid: payment === 'paid',
      items: lines.map((line) => ({
        stockItemId: line.stock.id,
        quantity: Number(line.quantity),
        unitPriceCents: eurosTextToCents(line.price),
      })),
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Verifique os dados da venda.');
      return;
    }
    if (lines.some((line) => Number(line.quantity) > line.stock.quantity)) {
      setError('A quantidade não pode exceder o stock disponível.');
      return;
    }
    setError('');
    sale.mutate(result.data);
  };
  const prices = lines.map((line) => eurosTextToCents(line.price));
  const total = lines.length && lines.every((line, i) => Number.isInteger(Number(line.quantity)) && Number(line.quantity) > 0 && prices[i] !== null && Number.isFinite(prices[i]) && prices[i]! >= 0)
    ? lines.reduce((sum, line, i) => sum + Number(line.quantity) * prices[i]!, 0)
    : null;

  return (
    <Dialog open onClose={sale.isPending ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="direct-sale-title">
      <DialogTitle id="direct-sale-title">Nova venda</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2">A venda é definitiva e retira as unidades escolhidas do stock.</Typography>
          <Typography variant="body2">A venda já foi paga?</Typography>
          <RadioGroup aria-label="Pagamento da venda" value={payment} onChange={(e) => setPayment(e.target.value === 'paid' ? 'paid' : 'unpaid')}>
            <FormControlLabel value="paid" control={<Radio />} label="Já foi paga" />
            <FormControlLabel value="unpaid" control={<Radio />} label="Ainda falta pagamento" />
          </RadioGroup>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Cliente" value={customerName} onChange={(e) => setCustomerName(e.target.value)} fullWidth />
          <TextField select label="Fonte de contacto" value={contactSource} onChange={(e) => {
            const value = CONTACT_SOURCES.find((source) => source === e.target.value);
            if (value) setContactSource(value);
          }}>
            {CONTACT_SOURCES.map((source) => <MenuItem key={source} value={source}>{CONTACT_SOURCE_LABELS[source]}</MenuItem>)}
          </TextField>
          <Box>
            <Typography variant="caption">Data da encomenda</Typography>
            <DateField aria-label="Data da encomenda" value={date} onChange={setDate} />
          </Box>
          <StockSearch
            reserved={(id) => lines.find((line) => line.stock.id === id)?.stock.quantity ?? 0}
            onSelect={(stock) => setLines((current) => [...current, { stock, quantity: '1', price: centsToInputText(stock.priceCents) }])}
          />
          {lines.map((line) => (
            <Box key={line.stock.id} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box>
                  <Typography sx={{ fontWeight: 600 }}>{line.stock.productName}</Typography>
                  <StockColors colors={line.stock.colors} />
                  <Typography variant="caption">{line.stock.quantity} disponíveis · custo {formatCents(line.stock.unitCostCents)}/un.</Typography>
                </Box>
                <IconButton aria-label={`Remover ${line.stock.productName}`} onClick={() => setLines((current) => current.filter((entry) => entry.stock.id !== line.stock.id))}>
                  <DeleteOutlineRounded />
                </IconButton>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <TextField label="Quantidade" type="number" value={line.quantity} onChange={(e) => update(line.stock.id, { quantity: e.target.value })} slotProps={{ htmlInput: { min: 1, max: line.stock.quantity, step: 1 } }} />
                <TextField label="Preço por unidade (€)" value={line.price} onChange={(e) => update(line.stock.id, { price: e.target.value })} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
              </Stack>
            </Box>
          ))}
          <Typography sx={{ fontWeight: 600 }}>Total: {total === null ? '—' : formatCents(total)}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={sale.isPending}>Cancelar</Button>
        <Button variant="contained" onClick={submit} disabled={sale.isPending}>{sale.isPending ? 'A guardar…' : 'Registar venda'}</Button>
      </DialogActions>
    </Dialog>
  );
}
