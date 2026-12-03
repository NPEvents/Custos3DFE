import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EuroRounded from '@mui/icons-material/EuroRounded';
import { Stack } from '@mui/material';
import { useState } from 'react';
import { BulkBar, BulkButton, useBulk, type Selection } from '../../components/bulk';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { statusColors, statusIcon } from '../../components/status';
import { DecimalField } from '../../components/ui';
import { PRINT_STATUS_LABELS, PRINT_STATUSES, type ProductDto } from '../../contract';
import { useInvalidateAll, useInvalidateProducts } from '../../hooks/queries';
import { eurosTextToCents, formatGrams } from '../../lib/format';
import { api } from '../../services/api';

const count = (n: number) => (n === 1 ? '1 produto' : `${n} produtos`);

export function ProductsBulkBar({ products, selection }: { products: ProductDto[]; selection: Selection }) {
  const [dialog, setDialog] = useState<'price' | 'delete' | null>(null);
  const [price, setPrice] = useState('');
  const [priceError, setPriceError] = useState('');
  const bulk = useBulk(selection, useInvalidateProducts(), () => setDialog(null));
  const removal = useBulk(selection, useInvalidateAll(), () => setDialog(null)); // também repõe stock
  const selected = products.filter((p) => selection.has(p.id));

  return (
    <>
      <BulkBar selection={selection} noun={['produto', 'produtos']}>
        {PRINT_STATUSES.map((s) => (
          <BulkButton
            key={s}
            startIcon={statusIcon[s]}
            disabled={bulk.isPending || selected.every((p) => p.printStatus === s)}
            sx={{ color: statusColors[s].fg }}
            onClick={() => bulk.mutate({ run: (ids) => api.products.bulkStatus(ids, s), done: (n) => `${count(n)} em «${PRINT_STATUS_LABELS[s]}».` })}
          >
            {PRINT_STATUS_LABELS[s]}
          </BulkButton>
        ))}
        <BulkButton
          startIcon={<EuroRounded />}
          onClick={() => {
            setPrice('');
            setPriceError('');
            setDialog('price');
          }}
        >
          Preço de venda
        </BulkButton>
        <BulkButton startIcon={<DeleteOutlineRounded />} sx={{ color: 'error.main' }} onClick={() => setDialog('delete')}>
          Eliminar
        </BulkButton>
      </BulkBar>

      <ConfirmDialog
        open={dialog === 'price'}
        title={`Preço de venda de ${count(selected.length)}`}
        confirmLabel="Guardar"
        busy={bulk.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() => {
          const cents = eurosTextToCents(price);
          if (cents === null || Number.isNaN(cents) || cents < 0) return setPriceError('Indique um preço válido.');
          bulk.mutate({ run: (ids) => api.products.bulkPrice(ids, cents), done: (n) => `Preço alterado em ${count(n)}.` });
        }}
      >
        <Stack spacing={2}>
          <span>Aplica o mesmo preço a todos. As encomendas já criadas mantêm o preço com que foram registadas.</span>
          <DecimalField label="Preço de venda praticado (€)" placeholder="0,00" autoFocus value={price} onChange={(e) => setPrice(e.target.value)} error={!!priceError} helperText={priceError} />
        </Stack>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'delete'}
        title={`Eliminar ${count(selected.length)}?`}
        confirmLabel="Eliminar"
        danger
        busy={removal.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() => removal.mutate({ run: (ids) => api.products.bulkDelete(ids), done: (n) => `${count(n)} eliminado${n === 1 ? '' : 's'} e stock reposto.` })}
      >
        São repostos <b>{formatGrams(selected.reduce((s, p) => s + p.filamentGrams, 0))}</b> de filamento nas respetivas bobinas. Os movimentos ficam no histórico de stock.
      </ConfirmDialog>
    </>
  );
}
