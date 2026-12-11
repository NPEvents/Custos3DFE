import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import type { OrderDto } from '../../contract';
import { keys, useInvalidateOrders } from '../../hooks/queries';
import { formatOrderNumber } from '../../lib/format';
import { api, errorMessage } from '../../services/api';

export function usePaymentAction() {
  const [order, setOrder] = useState<OrderDto | null>(null);
  const toast = useToast();
  const qc = useQueryClient();
  const invalidate = useInvalidateOrders();
  const payment = useMutation({
    mutationFn: ({ id, paid }: { id: string; paid: boolean }) => api.orders.setPayment(id, paid),
    onSuccess: async (updated) => {
      qc.setQueryData(keys.order(updated.id), updated);
      setOrder(null);
      await invalidate();
      toast.success(updated.paid ? 'Pagamento registado.' : 'Venda marcada como por pagar.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const dialog = (
    <ConfirmDialog
      open={!!order}
      title={order?.paid ? 'Marcar como por pagar?' : 'Registar pagamento?'}
      confirmLabel={order?.paid ? 'Sim, falta pagamento' : 'Sim, foi paga'}
      busy={payment.isPending}
      onClose={() => setOrder(null)}
      onConfirm={() => order && payment.mutate({ id: order.id, paid: !order.paid })}
    >
      Confirma que {order && <b>{formatOrderNumber(order.number)}</b>} {order?.paid ? 'ainda não foi paga' : 'foi paga'}?
    </ConfirmDialog>
  );
  return { askPayment: setOrder, paymentDialog: dialog };
}
