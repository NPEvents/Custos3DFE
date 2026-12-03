import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EuroRounded from '@mui/icons-material/EuroRounded';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import { Box, Button, Stack, Typography } from '@mui/material';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ContactSourceLabel, OrderStatusChip, PrintProgress } from '../../components/orderStatus';
import { ErrorState, KeyValueRow, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { useOrder } from '../../hooks/queries';
import { formatCents, formatDateTime, formatOrderNumber, formatYmd } from '../../lib/format';
import { errorMessage } from '../../services/api';
import { OrderItemsChecklist } from './OrderItemsChecklist';
import { useOrderActions } from './useOrderActions';

export function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: o, isLoading, error, refetch } = useOrder(id);
  const { ask, dialog } = useOrderActions(() => navigate('/encomendas', { replace: true }));

  if (isLoading) return <LoadingState />;
  if (error || !o) return <ErrorState message={error ? errorMessage(error) : 'Encomenda não encontrada.'} onRetry={() => refetch()} />;

  const allPrinted = o.itemCount > 0 && o.printedCount === o.itemCount;
  const sold = o.status === 'sold';

  return (
    <>
      <PageHeader
        title={
          <Stack direction="row" spacing={1.5} useFlexGap component="span" sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <span>Encomenda {formatOrderNumber(o.number)}</span>
            <OrderStatusChip status={o.status} />
          </Stack>
        }
        subtitle={`${o.customerName} · ${formatYmd(o.orderDate)}`}
        actions={
          <>
            <Button variant="outlined" startIcon={<ArrowBackRounded />} onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(sold ? '/vendas' : '/encomendas'))}>
              Voltar
            </Button>
            {!sold && (
              <Button variant="outlined" startIcon={<EditOutlined />} component={Link} to={`/encomendas/${o.id}/editar`}>
                Editar
              </Button>
            )}
            {o.status === 'pending' && (
              <Button variant="outlined" startIcon={<PrintOutlined />} onClick={() => ask('start', o)}>
                Pôr em impressão
              </Button>
            )}
            {o.status !== 'ready' && !sold && allPrinted && (
              <Button variant="outlined" startIcon={<TaskAltRounded />} onClick={() => ask('ready', o)}>
                Marcar como pronta
              </Button>
            )}
            {o.status === 'ready' && (
              <Button variant="contained" startIcon={<EuroRounded />} onClick={() => ask('sell', o)}>
                Marcar como vendida
              </Button>
            )}
            {sold && (
              <Button variant="outlined" startIcon={<UndoRounded />} onClick={() => ask('unsell', o)}>
                Anular venda
              </Button>
            )}
            {!sold && (
              <Button variant="outlined" startIcon={<DeleteOutlineRounded />} sx={{ color: 'error.main' }} onClick={() => ask('delete', o)}>
                Eliminar
              </Button>
            )}
          </>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' }, alignItems: 'start' }}>
        <SectionCard
          title="Produtos"
          subtitle={sold ? 'Encomenda vendida.' : 'Marque cada produto à medida que é impresso.'}
          action={<PrintProgress printed={o.printedCount} total={o.itemCount} />}
        >
          <OrderItemsChecklist order={o} />
          {o.status === 'ready' && (
            <Box sx={{ mt: 2, p: 2, borderRadius: 2.5, bgcolor: 'success.light', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
              <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 500 }}>
                Tudo impresso — encomenda pronta para venda.
              </Typography>
              <Button size="small" variant="outlined" startIcon={<EuroRounded />} onClick={() => ask('sell', o)}>
                Marcar como vendida
              </Button>
            </Box>
          )}
        </SectionCard>

        <Stack spacing={2.5}>
          <SectionCard title="Cliente">
            <KeyValueRow textValue label="Nome" value={o.customerName} />
            <KeyValueRow label="Fonte de contacto" value={<ContactSourceLabel source={o.contactSource} />} />
            <KeyValueRow label="Data da encomenda" value={formatYmd(o.orderDate)} last={!o.notes} />
            {o.notes && (
              <Box sx={{ pt: 1.5 }}>
                <Typography variant="caption">Notas</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                  {o.notes}
                </Typography>
              </Box>
            )}
          </SectionCard>

          <SectionCard title="Valores">
            <KeyValueRow label="Total" value={formatCents(o.totalCents)} strong />
            <KeyValueRow label="Custo de produção" value={formatCents(o.costCents)} />
            <KeyValueRow
              label="Ganho estimado"
              hint="total − custo"
              value={
                <Box component="span" sx={{ color: o.profitCents < 0 ? 'error.main' : 'success.main' }}>
                  {formatCents(o.profitCents)}
                </Box>
              }
              last
            />
          </SectionCard>

          <SectionCard title="Histórico">
            <KeyValueRow label="Criada" value={formatDateTime(o.createdAt)} />
            <KeyValueRow label="Pronta para venda" value={o.readyAt ? formatDateTime(o.readyAt) : '—'} />
            <KeyValueRow label="Vendida" value={o.soldAt ? formatDateTime(o.soldAt) : '—'} last />
          </SectionCard>
        </Stack>
      </Box>
      {dialog}
    </>
  );
}
