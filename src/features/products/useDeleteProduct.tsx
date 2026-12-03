import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import { useInvalidateAll } from '../../hooks/queries';
import { api, errorMessage } from '../../services/api';

interface Target {
  id: string;
  name: string;
}

/** Confirmação + eliminação (lógica: as encomendas que o usam ficam como estão). */
export function useDeleteProduct(onDeleted?: () => void) {
  const [target, setTarget] = useState<Target | null>(null);
  const invalidate = useInvalidateAll();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: (id: string) => api.products.remove(id),
    onSuccess: async () => {
      toast.success('Produto eliminado.');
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
          O produto <b>«{target.name}»</b> deixa de aparecer no catálogo. As encomendas que já o têm ficam como estão e o stock das bobinas não muda.
        </>
      )}
    </ConfirmDialog>
  );

  return { confirmDelete: setTarget, dialog };
}
