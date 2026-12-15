import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useToast } from '../../components/toast';
import type { OrderDto } from '../../contract';
import { useApplyOrder } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';
import { OrderCostsField, orderCostQty, orderCostUnitCents, quantityText, type OrderCostLine } from './OrderCostsField';

/**
 * Edita os custos adicionais de uma encomenda ou venda já gravada (também de uma venda, que fica
 * vendida — só os custos mudam). O preço unitário de cada custo pode ser alterado só aqui.
 */
export function OrderCostsDialog({ order, onClose }: { order: OrderDto; onClose: () => void }) {
  const toast = useToast();
  const apply = useApplyOrder();
  const [costLines, setCostLines] = useState<OrderCostLine[]>(() =>
    (order.costs ?? []).map((c) => ({ ...c, quantity: quantityText(c.quantity) })),
  );
  const [error, setError] = useState('');
  const save = useMutation({
    mutationFn: (costs: Array<{ costId: string; quantity: number; unitCostCents?: number }>) => api.orders.setCosts(order.id, costs),
    onSuccess: async (updated) => {
      await apply(updated, order.status);
      toast.success('Custos adicionais guardados.');
      onClose();
    },
    onError: (e) => setError(errorMessage(e)),
  });

  const submit = () => {
    const costs = costLines.map((c) => ({
      costId: c.costId,
      quantity: orderCostQty(c),
      // Preço original mantém-se em cêntimos (sem arredondamentos); só os alterados vão no campo novo
      ...(c.unitPrice !== undefined && c.unitPrice.trim() !== '' ? { unitCostCents: orderCostUnitCents(c) } : {}),
    }));
    if (costLines.some((c) => orderCostQty(c) <= 0 || !Number.isFinite(orderCostUnitCents(c)) || orderCostUnitCents(c) < 0)) {
      setError('Indique uma quantidade e um preço unitário válidos em cada custo adicional.');
      return;
    }
    setError('');
    save.mutate(costs);
  };

  return (
    <Dialog open onClose={save.isPending ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="order-costs-title">
      <DialogTitle id="order-costs-title">Custos adicionais</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">
            Os custos adicionais contam para o custo total e para o ganho desta encomenda. O preço unitário que alterar aqui fica só nesta encomenda (não muda o
            custo em Custos).
          </Alert>
          {error && <Alert severity="error">{error}</Alert>}
          <OrderCostsField value={costLines} onChange={setCostLines} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} disabled={save.isPending}>
          Cancelar
        </Button>
        <Button variant="contained" onClick={submit} disabled={save.isPending}>
          {save.isPending ? 'A guardar…' : 'Guardar custos'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
