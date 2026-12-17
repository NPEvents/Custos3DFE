import AddRounded from '@mui/icons-material/AddRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PowerSettingsNewRounded from '@mui/icons-material/PowerSettingsNewRounded';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import { Box, Button, Card, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import type { PrinterDto } from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useToast } from '../../components/toast';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { keys, usePrinters } from '../../hooks/queries';
import { formatCents, formatFactor, formatNumber, formatPerHour } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { PrinterDialog } from './PrinterDialog';
import { PaidByCell } from '../../components/PaidByCell';
import type { SplitDraft } from '../../components/PersonSplitField';

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, py: 0.5 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" className="tabular" sx={{ whiteSpace: 'nowrap' }}>
        {value}
      </Typography>
    </Stack>
  );
}

function PrinterCard({ p, onEdit }: { p: PrinterDto; onEdit: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const toggle = useMutation({
    mutationFn: () => api.printers.setActive(p.id, !p.isActive),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: keys.printers });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.success(r.isActive ? 'Impressora ativada.' : 'Impressora desativada.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const savePaidBy = async (printer: PrinterDto, patch: { paidBy?: SplitDraft[]; electricityPaidBy?: SplitDraft[] }) => {
    await api.printers.update(printer.id, {
      name: printer.name,
      purchasePriceCents: printer.purchasePriceCents,
      initialExtraCostCents: printer.initialExtraCostCents,
      lifespanYears: printer.lifespanYears,
      uptimePercent: printer.uptimePercent,
      annualMaintenanceCents: printer.annualMaintenanceCents,
      powerWatts: printer.powerWatts,
      electricityPricePerKwh: printer.electricityPricePerKwh,
      bufferFactor: printer.bufferFactor,
      isActive: printer.isActive,
      paidBy: patch.paidBy ?? printer.paidBy.map((x) => ({ personId: x.personId, amountCents: x.amountCents })),
      electricityPaidBy: patch.electricityPaidBy ?? printer.electricityPaidBy.map((x) => ({ personId: x.personId, amountCents: x.amountCents })),
    });
    toast.success('Quem pagou atualizado.');
    await Promise.all([qc.invalidateQueries({ queryKey: keys.printers }), qc.invalidateQueries({ queryKey: keys.dashboard }), qc.invalidateQueries({ queryKey: keys.persons })]);
  };
  return (
    <Card sx={{ p: 2.5, opacity: p.isActive ? 1 : 0.7 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }} noWrap>
            {p.name}
          </Typography>
          <Typography variant="caption" sx={{ fontSize: '0.8125rem' }}>
            {p.isActive ? 'Ativa' : 'Inativa'} · {p.productCount === 1 ? '1 produto' : `${p.productCount} produtos`}
          </Typography>
        </Box>
        <Stack direction="row">
          <Tooltip title="Editar">
            <IconButton onClick={onEdit} aria-label={`Editar ${p.name}`}>
              <EditOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={p.isActive ? 'Desativar' : 'Ativar'}>
            <IconButton
              onClick={() => toggle.mutate()}
              disabled={toggle.isPending}
              aria-label={`${p.isActive ? 'Desativar' : 'Ativar'} ${p.name}`}
              sx={{ color: p.isActive ? 'primary.main' : 'text.secondary' }}
            >
              <PowerSettingsNewRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>
      <Box sx={{ bgcolor: tokens.surfaceMuted, borderRadius: 2.5, px: 2, py: 1.5, my: 2 }}>
        <Typography variant="overline" component="div">
          Custo máquina/hora
        </Typography>
        <Typography className="tabular" sx={{ fontSize: '1.6rem', fontWeight: 600, letterSpacing: '-0.01em' }}>
          {formatPerHour(p.machineCostPerHour)}
        </Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 3 }}>
        <Spec label="Aquisição" value={formatCents(p.purchasePriceCents)} />
        <Spec label="Vida útil" value={`${formatNumber(p.lifespanYears)} ${p.lifespanYears === 1 ? 'ano' : 'anos'}`} />
        <Spec label="Uptime" value={`${formatNumber(p.uptimePercent)} %`} />
        <Spec label="Manutenção" value={`${formatCents(p.annualMaintenanceCents)}/ano`} />
        <Spec label="Potência" value={`${formatNumber(p.powerWatts)} W`} />
        <Spec label="Eletricidade" value={`${formatNumber(p.electricityPricePerKwh, 2, 4)} €/kWh`} />
        <Spec label="Extra inicial" value={formatCents(p.initialExtraCostCents)} />
        <Spec label="Buffer" value={formatFactor(p.bufferFactor)} />
      </Box>
      <Box sx={{ mt: 1.5, pt: 1.5, borderTop: `1px solid ${tokens.border}` }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
            Pago por
          </Typography>
          <PaidByCell
            paidBy={p.paidBy}
            totalCents={p.purchasePriceCents + p.initialExtraCostCents}
            label={p.name}
            save={(splits) => savePaidBy(p, { paidBy: splits })}
          />
        </Stack>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
            Eletricidade
          </Typography>
          <PaidByCell paidBy={p.electricityPaidBy} mode="share" totalCents={null} label={`eletricidade de ${p.name}`} save={(splits) => savePaidBy(p, { electricityPaidBy: splits.map((s) => ({ personId: s.personId, amountCents: Math.max(1, s.amountCents) })) })} />
        </Stack>
      </Box>
    </Card>
  );
}

export function PrintersPage() {
  const { data, isLoading, error, refetch } = usePrinters();
  const [dialog, setDialog] = useState<{ open: boolean; printer: PrinterDto | null }>({ open: false, printer: null });

  return (
    <>
      <PageHeader
        title="Impressoras"
        subtitle="Define os custos de cada máquina. O custo por hora é calculado a partir da depreciação, manutenção, energia e fator buffer."
        actions={
          <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true, printer: null })}>
            Nova impressora
          </Button>
        }
      />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && data.length === 0 && (
        <EmptyState
          icon={<PrintOutlined />}
          title="Nenhuma impressora configurada"
          description="Adicione a sua impressora para calcular o custo da máquina por hora usado em cada produto."
          action={
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => setDialog({ open: true, printer: null })}>
              Nova impressora
            </Button>
          }
        />
      )}
      {data && data.length > 0 && (
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' } }}>
          {data.map((p) => (
            <PrinterCard key={p.id} p={p} onEdit={() => setDialog({ open: true, printer: p })} />
          ))}
        </Box>
      )}
      <PrinterDialog open={dialog.open} printer={dialog.printer} onClose={() => setDialog((d) => ({ ...d, open: false }))} />
    </>
  );
}
