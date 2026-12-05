import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { Box, MenuItem, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { BulkBar, BulkButton, useBulk, type Selection } from '../../components/bulk';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DateField } from '../../components/DateField';
import { orderStatusColors, orderStatusIcon } from '../../components/orderStatus';
import { FormField } from '../../components/ui';
import { CONTACT_SOURCE_LABELS, CONTACT_SOURCES, ORDER_STATUS_LABELS, type ContactSource, type OrderBulkChanges, type OrderDto, type OrderStatus } from '../../contract';
import { useInvalidateOrders } from '../../hooks/queries';
import { formatOrderNumber } from '../../lib/format';
import { api } from '../../services/api';
import { statusEffects } from './useOrderActions';

/** Encomendas que mudam com o estado pedido: todas as que ainda não estão nele (as mesmas regras da API). */
const eligible = (o: OrderDto, target: OrderStatus) =>
  o.status !== 'sold' && o.status !== target && !(o.inventoryFlow && target !== 'printing');
const count = (n: number) => (n === 1 ? '1 encomenda' : `${n} encomendas`);

type Dialog = { kind: 'status'; status: OrderStatus } | { kind: 'edit' } | { kind: 'delete' } | null;

export function OrdersBulkBar({ orders, selection }: { orders: OrderDto[]; selection: Selection }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [source, setSource] = useState<ContactSource | ''>('');
  const [date, setDate] = useState('');
  const bulk = useBulk(selection, useInvalidateOrders(), () => setDialog(null));
  const selected = orders.filter((o) => selection.has(o.id));
  const target = dialog?.kind === 'status' ? dialog.status : null;
  const able = target ? selected.filter((o) => eligible(o, target)) : [];

  const confirm = () => {
    if (target) {
      bulk.mutate({ run: (ids) => api.orders.bulkStatus(ids, target), done: (n) => `${count(n)} em «${ORDER_STATUS_LABELS[target]}».` });
    } else if (dialog?.kind === 'delete') {
      bulk.mutate({ run: (ids) => api.orders.bulkDelete(ids), done: (n) => (n === 1 ? '1 encomenda eliminada.' : `${n} encomendas eliminadas.`) });
    } else {
      const changes: OrderBulkChanges = { ...(source && { contactSource: source }), ...(date && { orderDate: date }) };
      if (Object.keys(changes).length === 0) return;
      bulk.mutate({ run: (ids) => api.orders.bulkUpdate(ids, changes), done: (n) => (n === 1 ? '1 encomenda alterada.' : `${n} encomendas alteradas.`) });
    }
  };

  return (
    <>
      <BulkBar selection={selection} noun={['encomenda', 'encomendas']}>
        {(['pending', 'printing', 'ready', 'sold'] as const).map((s) => (
          <BulkButton
            key={s}
            startIcon={orderStatusIcon[s]}
            disabled={!selected.some((o) => eligible(o, s))}
            onClick={() => setDialog({ kind: 'status', status: s })}
            sx={{ color: orderStatusColors[s].fg }}
          >
            {ORDER_STATUS_LABELS[s]}
          </BulkButton>
        ))}
        <BulkButton
          startIcon={<EditOutlined />}
          onClick={() => {
            setSource('');
            setDate('');
            setDialog({ kind: 'edit' });
          }}
        >
          Editar
        </BulkButton>
        <BulkButton startIcon={<DeleteOutlineRounded />} sx={{ color: 'error.main' }} onClick={() => setDialog({ kind: 'delete' })}>
          Eliminar
        </BulkButton>
      </BulkBar>

      <ConfirmDialog
        open={!!target}
        title={`Mudar o estado de ${count(able.length)}?`}
        confirmLabel={target ? `Sim, passar a «${ORDER_STATUS_LABELS[target]}»` : ''}
        busy={bulk.isPending}
        onClose={() => setDialog(null)}
        onConfirm={confirm}
      >
        <Stack spacing={1}>
          <span>
            Atenção: está a mudar o estado {able.length === 1 ? 'desta encomenda' : 'destas encomendas'} para <b>«{target && ORDER_STATUS_LABELS[target]}»</b>. Quer
            mesmo fazer isso?
          </span>
          <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
            {able.slice(0, 8).map((o) => (
              <li key={o.id}>
                <b>{formatOrderNumber(o.number)}</b> {o.customerName}: «{ORDER_STATUS_LABELS[o.status]}» → «{target && ORDER_STATUS_LABELS[target]}»
              </li>
            ))}
            {able.length > 8 && <li>e mais {able.length - 8}</li>}
          </Box>
          {target &&
            statusEffects(able, target).map((e, i) => (
              <span key={i}>{e}</span>
            ))}
          {able.length < selected.length && (
            <span>
              {selected.length - able.length === 1 ? '1 selecionada é ignorada' : `${selected.length - able.length} selecionadas são ignoradas`}: já está neste estado, é definitiva ou exige confirmação individual.
            </span>
          )}
        </Stack>
      </ConfirmDialog>

      <ConfirmDialog open={dialog?.kind === 'edit'} title={`Editar ${count(selected.length)}`} confirmLabel="Guardar" busy={bulk.isPending} onClose={() => setDialog(null)} onConfirm={confirm}>
        <Stack spacing={2}>
          <span>Só são alterados os campos que preencher.</span>
          <FormField label="Fonte de contacto" select value={source} onChange={(e) => setSource(e.target.value as ContactSource | '')} slotProps={{ select: { displayEmpty: true } }}>
            <MenuItem value="">Não alterar</MenuItem>
            {CONTACT_SOURCES.map((s) => (
              <MenuItem key={s} value={s}>
                {CONTACT_SOURCE_LABELS[s]}
              </MenuItem>
            ))}
          </FormField>
          <Box>
            <Typography variant="body2" color="text.primary" sx={{ fontWeight: 500, mb: 0.75 }}>
              Data da encomenda
            </Typography>
            <DateField aria-label="Data da encomenda" placeholder="Não alterar" value={date} onChange={setDate} />
          </Box>
        </Stack>
      </ConfirmDialog>

      <ConfirmDialog open={dialog?.kind === 'delete'} title={`Eliminar ${count(selected.length)}?`} confirmLabel="Eliminar" danger busy={bulk.isPending} onClose={() => setDialog(null)} onConfirm={confirm}>
        As encomendas selecionadas e as suas linhas são eliminadas. Os produtos do catálogo e o stock não são afetados.
      </ConfirmDialog>
    </>
  );
}
