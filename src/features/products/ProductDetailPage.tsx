import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import AutorenewRounded from '@mui/icons-material/AutorenewRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, Button, Card, Divider, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ColorDot } from '../../components/color';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ProductImage } from '../../components/ProductImage';
import { PrintStatusMenu } from '../../components/status';
import { useToast } from '../../components/toast';
import { ErrorState, KeyValueRow, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { useCalcHistory, useFilaments, useInvalidateAll, useProduct } from '../../hooks/queries';
import { formatCents, formatDateTime, formatDuration, formatFactor, formatGrams, formatNumber, formatPercent, formatPerHour } from '../../lib/format';
import { api, apiUrl, errorMessage } from '../../services/api';
import { useDeleteProduct } from './useDeleteProduct';

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateAll();
  const { data: p, isLoading, error, refetch } = useProduct(id);
  const filaments = useFilaments();
  const history = useCalcHistory(id);
  const [confirmRecalc, setConfirmRecalc] = useState(false);
  const { confirmDelete, dialog } = useDeleteProduct(() => navigate('/produtos', { replace: true }));

  const recalc = useMutation({
    mutationFn: () => api.products.recalculate(id!),
    onSuccess: async () => {
      setConfirmRecalc(false);
      toast.success('Produto recalculado com os parâmetros atuais.');
      await invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <LoadingState />;
  if (error || !p) return <ErrorState message={error ? errorMessage(error) : 'Produto não encontrado.'} onRetry={() => refetch()} />;

  const spool = filaments.data?.find((s) => s.id === p.spool.id);
  const duration = p.printHours * 60 + p.printMinutes;
  const s = p.snapshot;

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={`Criado em ${formatDateTime(p.createdAt)} · Última alteração ${formatDateTime(p.updatedAt)}`}
        actions={
          <>
            <Button variant="outlined" startIcon={<ArrowBackRounded />} onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/produtos'))}>
              Voltar
            </Button>
            <Button variant="outlined" startIcon={<EditOutlined />} component={Link} to={`/produtos/${p.id}/editar`}>
              Editar
            </Button>
            <Button
              variant="outlined"
              startIcon={<DeleteOutlineRounded />}
              sx={{ color: 'error.main' }}
              onClick={() => confirmDelete({ id: p.id, name: p.name, filamentGrams: p.filamentGrams, spoolName: p.spool.name })}
            >
              Eliminar
            </Button>
          </>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 460px' }, alignItems: 'start' }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <SectionCard title="Dados de entrada">
            <Box sx={{ containerType: 'inline-size' }}>
            <Box sx={{ display: 'grid', columnGap: 5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', '@500': 'repeat(2, minmax(0, 1fr))' } }}>
              <Box>
                <KeyValueRow
                  label="Bobina"
                  textValue
                  value={
                    <Stack direction="row" spacing={1} component="span" sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
                      <ColorDot hex={p.spool.colorHex} title={p.spool.color ?? undefined} />
                      <Box component="span" sx={{ minWidth: 0 }}>
                        {p.spool.name}
                      </Box>
                    </Stack>
                  }
                />
                <KeyValueRow textValue label="Material" value={[p.spool.materialType, p.spool.color].filter(Boolean).join(' · ') || '—'} />
                <KeyValueRow label="Gramas consumidas" value={formatGrams(p.filamentGrams)} />
                <KeyValueRow textValue label="Impressora" value={p.printer.name} last />
              </Box>
              <Box>
                <Divider sx={{ display: { '@500': 'none' } }} />
                <KeyValueRow label="Duração" value={formatDuration(duration)} />
                <KeyValueRow label="Mão de obra" value={`${p.laborMinutes} min`} />
                <KeyValueRow label="Custo adicional" value={formatCents(p.additionalCostCents)} />
                <KeyValueRow label="Estado" value={<PrintStatusMenu productId={p.id} status={p.printStatus} />} last />
              </Box>
            </Box>
            </Box>
            {p.modelUrl && (
              <Button variant="outlined" size="small" startIcon={<OpenInNewRounded />} component="a" href={p.modelUrl} target="_blank" rel="noopener noreferrer" sx={{ mt: 2 }}>
                Ver modelo em {new URL(p.modelUrl).hostname.replace(/^www\./, '')}
              </Button>
            )}
            {p.notes && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="caption">Notas</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                  {p.notes}
                </Typography>
              </Box>
            )}
          </SectionCard>

          <SectionCard title="Decomposição dos custos" subtitle="Valores gravados no momento do registo">
            <KeyValueRow label="Custo do material" hint="(g ÷ 1000) × €/kg × fator" value={formatCents(p.materialCostCents)} />
            <KeyValueRow label="Custo da máquina" hint="horas × custo máquina/hora" value={formatCents(p.machineCostCents)} />
            <KeyValueRow label="Custo da mão de obra" hint="(min ÷ 60) × €/h" value={formatCents(p.laborCostCents)} />
            <KeyValueRow label="Custo adicional" value={formatCents(p.additionalCostCents)} />
            <KeyValueRow
              label="Extras"
              hint={p.extras.map((e) => (e.quantity === 1 ? e.name : `${formatNumber(e.quantity, 0, 4)}× ${e.name}`)).join(', ') || undefined}
              value={formatCents(p.extrasCostCents)}
            />
            <KeyValueRow label="Custo total" hint="soma das parcelas" value={formatCents(p.totalCostCents)} strong last />
          </SectionCard>

          <SectionCard title="Venda">
            <KeyValueRow label="Sugestão de venda sem IVA" hint="total ÷ (1 − margem)" value={formatCents(p.suggestedSaleWithoutVatCents)} />
            <KeyValueRow label="Preço sugerido com IVA" hint="sem IVA × (1 + IVA)" value={formatCents(p.suggestedSaleWithVatCents)} />
            <KeyValueRow label="Preço de venda praticado" value={p.actualSalePriceCents === null ? 'Ainda sem venda' : formatCents(p.actualSalePriceCents)} strong />
            <KeyValueRow
              label="Valor M/H"
              hint="venda ÷ duração"
              value={p.valuePerPrintHourCents === null ? 'Não disponível' : `${formatCents(p.valuePerPrintHourCents)}/h`}
              last
            />
          </SectionCard>
        </Stack>

        <Stack spacing={2.5}>
          {p.imageUrl && (
            <Card sx={{ p: 1.5 }}>
              <ProductImage url={p.imageUrl} alt={p.name} size="100%" radius={2} onClick={() => window.open(apiUrl(p.imageUrl)!, '_blank', 'noopener')} />
              {p.imageRef && (
                <Typography variant="caption" component="p" sx={{ mt: 1, px: 0.5, overflowWrap: 'anywhere' }}>
                  {p.imageRef}
                </Typography>
              )}
            </Card>
          )}
          <SectionCard
            title="Parâmetros usados"
            subtitle={`Snapshot guardado com o produto · versão de cálculo ${p.calculationVersion}`}
            action={
              <Tooltip title="Recalcular com parâmetros atuais">
                <IconButton onClick={() => setConfirmRecalc(true)} aria-label="Recalcular com parâmetros atuais">
                  <AutorenewRounded />
                </IconButton>
              </Tooltip>
            }
          >
            <KeyValueRow label="Preço do filamento" value={`${formatCents(s.filamentPricePerKgCents)}/kg`} />
            <KeyValueRow label="Fator de eficiência" value={formatFactor(s.efficiencyFactor)} />
            <KeyValueRow label="Custo máquina/hora" value={formatPerHour(s.machineCostPerHour)} />
            <KeyValueRow label="Mão de obra" value={`${formatCents(s.laborHourlyRateCents)}/h`} />
            <KeyValueRow label="IVA" value={formatPercent(s.vatPercent)} />
            <KeyValueRow label="Margem" value={formatPercent(s.marginPercent)} last />
            <Typography variant="caption" component="p" sx={{ mt: 2, lineHeight: 1.6 }}>
              Impressora no registo: {s.printer.name} — {formatCents(s.printer.purchasePriceCents)}, {formatNumber(s.printer.lifespanYears)} anos, uptime{' '}
              {formatNumber(s.printer.uptimePercent)}%, {formatNumber(s.printer.powerWatts)} W, buffer {formatFactor(s.printer.bufferFactor)}.
            </Typography>
            <Typography variant="caption" component="p" sx={{ mt: 1, lineHeight: 1.6 }}>
              Alterações posteriores aos parâmetros não alteram este registo. Use recalcular para aplicar os valores atuais.
            </Typography>
          </SectionCard>

          <SectionCard title="Stock atual da bobina">
            <KeyValueRow label={p.spool.name} value={spool ? formatGrams(spool.currentStockGrams) : '—'} strong last />
            {spool && (
              <Typography variant="caption" component="p" sx={{ mt: 1.5 }}>
                Peso inicial: {formatGrams(spool.initialWeightGrams)} · Limite de aviso: {formatGrams(spool.lowStockThresholdGrams)}
              </Typography>
            )}
          </SectionCard>

          {history.data && history.data.length > 0 && (
            <SectionCard title="Histórico de cálculo" subtitle="Valores anteriores deste produto">
              {history.data.map((h, i) => (
                <KeyValueRow
                  key={h.id}
                  label={`Versão ${h.calculationVersion} · ${formatDateTime(h.createdAt)}`}
                  value={`${formatCents(h.values.totalCostCents)} · sug. ${formatCents(h.values.suggestedSaleWithVatCents)}`}
                  last={i === history.data.length - 1}
                />
              ))}
            </SectionCard>
          )}
        </Stack>
      </Box>

      <ConfirmDialog
        open={confirmRecalc}
        title="Recalcular com parâmetros atuais?"
        confirmLabel="Recalcular"
        busy={recalc.isPending}
        onClose={() => setConfirmRecalc(false)}
        onConfirm={() => recalc.mutate()}
      >
        Os custos e o preço sugerido passarão a usar os valores atuais da bobina, da impressora e da configuração de venda (IVA, margem e mão de obra). Os valores
        atuais deste produto ficam guardados no histórico de cálculo. O stock não é alterado.
      </ConfirmDialog>
      {dialog}
    </>
  );
}
