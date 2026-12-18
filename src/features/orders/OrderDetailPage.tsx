import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import EuroRounded from '@mui/icons-material/EuroRounded';
import { useMutation } from '@tanstack/react-query';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ContactSourceLabel, OrderStatusChip, PrintProgress } from '../../components/orderStatus';
import { ErrorState, KeyValueRow, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { useOrder } from '../../hooks/queries';
import { formatCents, formatDateTime, formatOrderNumber, formatUnitCost, formatYmd } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { OrderCostsDialog } from './OrderCostsDialog';
import { DirectSaleDialog } from '../sales/DirectSaleDialog';
import { OrderItemsChecklist } from './OrderItemsChecklist';
import { ChangeStatusButton, useOrderActions } from './useOrderActions';
import { usePaymentAction } from './usePaymentAction';

export function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: o, isLoading, error, refetch } = useOrder(id);
  const { ask, dialog } = useOrderActions(() => navigate(o?.kind === 'stock' ? '/stock' : o?.status === 'sold' ? '/vendas' : '/encomendas', { replace: true }));
  const [editingSale, setEditingSale] = useState(false);
  const [editingCosts, setEditingCosts] = useState(false);
  const { askPayment, paymentDialog } = usePaymentAction();

  if (isLoading) return <LoadingState />;
  if (error || !o) return <ErrorState message={error ? errorMessage(error) : 'Encomenda não encontrada.'} onRetry={() => refetch()} />;

  const sold = o.status === 'sold';
  const isStock = o.kind === 'stock';
  const base = isStock ? '/stock' : '/encomendas';
  /** Stock: unidades impressas (já em «Produtos em stock»). */
  const inStock = o.items.filter((i) => i.printed).reduce((n, i) => n + i.quantity, 0);
  const qty = o.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <>
      <PageHeader
        title={
          <Stack direction="row" spacing={1.5} useFlexGap component="span" sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              {isStock ? 'Stock' : 'Encomenda'} {formatOrderNumber(o.number)}
            </span>
            <OrderStatusChip status={o.status} kind={o.kind} paid={o.paid} />
          </Stack>
        }
        subtitle={isStock ? `Criado a ${formatYmd(o.orderDate)}` : `${o.customerName} · ${formatYmd(o.orderDate)}`}
        actions={
          <>
            <Button variant="outlined" startIcon={<ArrowBackRounded />} onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(sold ? '/vendas' : base))}>
              Voltar
            </Button>
            {sold ? (
              <Button variant="outlined" startIcon={<EditOutlined />} onClick={() => setEditingSale(true)}>
                Editar venda
              </Button>
            ) : (
              <Button variant="outlined" startIcon={<EditOutlined />} component={Link} to={`${base}/${o.id}/editar`}>
                Editar
              </Button>
            )}
            <ChangeStatusButton order={o} ask={ask} />
            {sold && !isStock && <Button variant={o.paid ? 'outlined' : 'contained'} startIcon={<EuroRounded />} onClick={() => askPayment(o)}>{o.paid ? 'Marcar como por pagar' : 'Marcar como paga'}</Button>}
            {!sold && (
              <Button
                variant="outlined"
                startIcon={<DeleteOutlineRounded />}
                sx={{ color: 'error.main' }}
                disabled={isStock && inStock > 0}
                title={isStock && inStock > 0 ? 'Os produtos impressos já estão em «Produtos em stock»' : undefined}
                onClick={() => ask('delete', o)}
              >
                Eliminar
              </Button>
            )}
            {sold && !isStock && (
              <Button variant="outlined" startIcon={<DeleteOutlineRounded />} sx={{ color: 'error.main' }} onClick={() => ask('delete', o)}>
                Eliminar venda
              </Button>
            )}
          </>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' }, alignItems: 'start' }}>
        <SectionCard
          title="Produtos"
          subtitle={sold ? 'Encomenda vendida.' : isStock ? 'Marque cada produto à medida que é impresso: só os impressos ficam disponíveis para encomendas.' : 'Marque cada produto à medida que é impresso.'}
          action={<PrintProgress printed={o.printedCount} total={o.itemCount} />}
        >
          <OrderItemsChecklist order={o} />
          {o.status === 'ready' && isStock && (
            <Box sx={{ mt: 2, p: 2, borderRadius: 2.5, bgcolor: 'success.light' }}>
              <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 500 }}>
                Tudo impresso — {qty === 1 ? '1 unidade entrou' : `${qty} unidades entraram`} em «Produtos em stock».
              </Typography>
            </Box>
          )}
          {o.status === 'ready' && !isStock && (
            <Box sx={{ mt: 2, p: 2, borderRadius: 2.5, bgcolor: 'success.light', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
              <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 500 }}>
                Tudo impresso — encomenda pronta para venda.
              </Typography>
              <Button size="small" variant="outlined" startIcon={<EuroRounded />} onClick={() => ask('sold', o)}>
                Marcar como vendida
              </Button>
            </Box>
          )}
        </SectionCard>

        {isStock ? (
          <Stack spacing={2.5}>
            <SectionCard title="Stock">
              <KeyValueRow label="Data de criação" value={formatYmd(o.orderDate)} />
              <KeyValueRow label="Unidades" value={String(qty)} />
              <KeyValueRow label="Já em stock" value={String(inStock)} />
              <KeyValueRow label="Custo de produção" value={formatCents(o.costCents)} strong last={!o.notes} />
              {o.notes && (
                <Box sx={{ pt: 1.5 }}>
                  <Typography variant="caption">Notas</Typography>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                    {o.notes}
                  </Typography>
                </Box>
              )}
            </SectionCard>
            <SectionCard title="Histórico">
              <KeyValueRow label="Criado" value={formatDateTime(o.createdAt)} />
              <KeyValueRow label="Em stock" value={o.readyAt ? formatDateTime(o.readyAt) : '—'} last />
            </SectionCard>
          </Stack>
        ) : (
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

            <SectionCard
              title="Valores"
              action={
                <Button size="small" variant="outlined" startIcon={<EditOutlined />} onClick={() => setEditingCosts(true)} aria-label="Editar custos adicionais">
                  Custos adicionais
                </Button>
              }
            >
              <KeyValueRow label="Total" value={formatCents(o.totalCents)} strong />
              <KeyValueRow label="Custo de produção" value={formatCents(o.costCents - (o.extraCostsCents ?? 0))} />
              {(o.costs ?? []).length > 0 && (
                <Box sx={{ mb: 1 }}>
                  <Typography variant="caption" component="div" sx={{ mb: 0.5 }}>
                    Custos adicionais
                  </Typography>
                  {(o.costs ?? []).map((c) => (
                    <KeyValueRow
                      key={c.costId}
                      label={`${c.name}${c.quantity === 1 ? '' : ` × ${c.quantity.toLocaleString('pt-PT')}`} · ${formatUnitCost(c.unitCostCents)}/un.`}
                      value={formatUnitCost(c.quantity * c.unitCostCents)}
                    />
                  ))}
                  {(o.costs ?? []).length === 0 && (
                    <Typography variant="caption" component="div" color="text.secondary">
                      Sem custos adicionais. Use «Custos adicionais» para acrescentar ou alterar.
                    </Typography>
                  )}
                </Box>
              )}
              <KeyValueRow label="Custo total" hint={o.extraCostsCents ? 'produção + custos adicionais' : undefined} value={formatCents(o.costCents)} />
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
        )}
      </Box>
      {dialog}
      {editingSale && <DirectSaleDialog sale={o} onClose={() => setEditingSale(false)} />}
      {editingCosts && <OrderCostsDialog order={o} onClose={() => setEditingCosts(false)} />}
      {paymentDialog}
    </>
  );
}
