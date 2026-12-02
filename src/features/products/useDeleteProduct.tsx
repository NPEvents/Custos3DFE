import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import { useInvalidateAll } from '../../hooks/queries';
import { formatGrams } from '../../lib/format';
import { api, errorMessage } from '../../services/api';

interface Target {
  id: string;
  name: string;
  filamentGrams: number;
  spoolName: string;
}

/** Confirmação + eliminação (a API repõe o stock na mesma transação). */
export function useDeleteProduct(onDeleted?: () => void) {
  const [target, setTarget] = useState<Target | null>(null);
  const invalidate = useInvalidateAll();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: (id: string) => api.products.remove(id),
    onSuccess: async () => {
      toast.success('Produto eliminado e stock reposto.');
      setTarget(null);
      onDeleted?.();
      await invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const dialog = (
    <ConfirmDialog
      open={!!target}
      title="Eliminar produto?"
      confirmLabel="Eliminar"
      danger
      busy={mutation.isPending}
      onClose={() => setTarget(null)}
      onConfirm={() => target && mutation.mutate(target.id)}
    >
      {target && (
        <>
          O produto <b>«{target.name}»</b> será eliminado e os <b>{formatGrams(target.filamentGrams)}</b> consumidos serão repostos na bobina{' '}
          <b>{target.spoolName}</b>. O movimento fica registado no histórico de stock.
        </>
      )}
    </ConfirmDialog>
  );

  return { confirmDelete: setTarget, dialog };
}
