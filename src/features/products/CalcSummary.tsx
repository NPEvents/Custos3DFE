import { Box, Card, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { profitPerPrintHourCents, type ProductPreviewDto } from '../../contract';
import { formatCents, formatDuration, formatFactor, formatNumber, formatPerHour } from '../../lib/format';
import { tokens } from '../../theme/theme';

function Row({ label, value, big, muted }: { label: string; value: string; big?: boolean; muted?: boolean }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 0.9, gap: 2 }}>
      <Typography variant="body2" sx={{ color: muted ? 'text.secondary' : 'text.primary', fontSize: '0.9rem' }}>
        {label}
      </Typography>
      <Typography className="tabular" sx={{ fontSize: big ? '1.15rem' : '0.9rem', fontWeight: big ? 600 : 500, textAlign: 'right' }}>
        {value}
      </Typography>
    </Stack>
  );
}

const sourceLabel: Record<ProductPreviewDto['parameters']['source'], string> = {
  current: 'Parâmetros atuais',
  snapshot: 'Parâmetros guardados no registo original',
  mixed: 'Parâmetros do registo + custo/hora atual da impressora trocada',
};

export function CalcSummary({ preview, loading, salePriceCents }: { preview: ProductPreviewDto | null; loading: boolean; salePriceCents: number | null }) {
  const v = (cents: number | undefined) => formatCents(cents ?? 0);
  const p = preview?.parameters;
  const profitPerHour = preview ? profitPerPrintHourCents(salePriceCents, preview.totalCostCents, preview.durationMinutes) : null;
  return (
    <Card sx={{ position: 'relative', overflow: 'hidden' }} aria-live="polite" aria-busy={loading}>
      {loading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, borderRadius: 0 }} />}
      <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
        <Typography variant="h3" component="h2">
          Resumo de cálculo
        </Typography>
        <Typography variant="subtitle2" sx={{ mt: 0.25 }}>
          Atualizado em tempo real
        </Typography>
      </Box>
      <Divider />
      <Box sx={{ px: 2.5, py: 1.5 }}>
        <Row label="Material (estimado)" value={v(preview?.materialCostCents)} />
        <Row label="Custo da máquina" value={v(preview?.machineCostCents)} />
        <Row label="Custo da mão de obra" value={v(preview?.laborCostCents)} />
        <Row label="Custo adicional" value={v(preview?.additionalCostCents)} />
        <Row label="Extras" value={v(preview?.extrasCostCents)} />
        <Divider sx={{ my: 1 }} />
        <Row label="Custo total" value={v(preview?.totalCostCents)} big />
        <Typography variant="caption">Duração: {formatDuration(preview?.durationMinutes ?? 0)}</Typography>
        <Divider sx={{ my: 1.25 }} />
        <Row label="Sugestão de venda sem IVA" value={v(preview?.suggestedSaleWithoutVatCents)} />
        <Row label="Preço sugerido com IVA" value={v(preview?.suggestedSaleWithVatCents)} big />
        <Row
          label="Lucro/h"
          muted
          value={profitPerHour === null ? 'Não disponível' : `${formatCents(profitPerHour)}/h`}
        />
      </Box>
      {p && (
        <Box sx={{ px: 2.5, py: 1.75, bgcolor: tokens.surfaceMuted, borderTop: `1px solid ${tokens.border}` }}>
          <Typography variant="caption" component="p" sx={{ lineHeight: 1.7 }}>
            Filamento default {formatCents(p.filamentPricePerKgCents)}/kg × {formatFactor(p.efficiencyFactor)} · Máquina {formatPerHour(p.machineCostPerHour)} · Mão de obra{' '}
            {formatCents(p.laborHourlyRateCents)}/h · IVA {formatNumber(p.vatPercent)}% · Margem {formatNumber(p.marginPercent)}%
          </Typography>
          <Typography variant="caption" component="p" sx={{ mt: 0.5, fontWeight: 500 }}>
            {sourceLabel[p.source]}
          </Typography>
        </Box>
      )}
    </Card>
  );
}
