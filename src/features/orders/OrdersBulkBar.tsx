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
import { formatCents, formatOrderNumber } from '../../lib/format';
import { api } from '../../services/api';

/** Encomendas que podem passar para o estado pedido (as mesmas regras da API). */
const eligible = (o: OrderDto, target: OrderStatus) => o.status !== target && (target !== 'sold' || o.status === 'ready');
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
  const unprinted = able.reduce((s, o) => s + o.itemCount - o.printedCount, 0);
  const printed = able.reduce((s, o) => s + o.printedCount, 0);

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
        title={target ? `Passar ${count(able.length)} a «${ORDER_STATUS_LABELS[target]}»?` : ''}
        confirmLabel="Confirmar"
        busy={bulk.isPending}
        onClose={() => setDialog(null)}
        onConfirm={confirm}
      >
        <Stack spacing={1}>
          <span>
            {able
              .slice(0, 8)
              .map((o) => `${formatOrderNumber(o.number)} ${o.customerName}`)
              .join(', ')}
            {able.length > 8 && ` e mais ${able.length - 8}`}
          </span>
          {target === 'ready' && unprinted > 0 && (
            <b>{unprinted === 1 ? '1 produto ainda por imprimir será marcado' : `${unprinted} produtos ainda por imprimir serão marcados`} como impresso{unprinted === 1 ? '' : 's'}.</b>
          )}
          {target === 'pending' && printed > 0 && (
            <b>{printed === 1 ? '1 produto marcado como impresso volta' : `${printed} produtos marcados como impressos voltam`} a «por imprimir».</b>
          )}
          {target === 'sold' && <span>Total: <b>{formatCents(able.reduce((s, o) => s + o.totalCents, 0))}</b>. Passam para Vendas.</span>}
          {able.length < selected.length && (
            <span>
              {selected.length - able.length === 1 ? '1 selecionada é ignorada' : `${selected.length - able.length} selecionadas são ignoradas`}:{' '}
              {target === 'sold' ? `só se vendem encomendas em «${ORDER_STATUS_LABELS.ready}».` : 'já estão neste estado.'}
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
