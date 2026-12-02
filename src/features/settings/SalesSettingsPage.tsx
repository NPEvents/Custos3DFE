import InfoOutlined from '@mui/icons-material/InfoOutlined';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { Box, Button, Card, Stack, Typography } from '@mui/material';
import { salesSettingsInputSchema } from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../../components/toast';
import { DecimalField, ErrorState, LoadingState, PageHeader } from '../../components/ui';
import { keys, useSalesSettings } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, eurosTextToCents, formatCents, formatDateTime, parseDecimal, toInputText } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';

export function SalesSettingsPage() {
  const { data, isLoading, error, refetch } = useSalesSettings();
  const [form, setForm] = useState({ vat: '', margin: '', labor: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (data) setForm({ vat: toInputText(data.vatPercent), margin: toInputText(data.marginPercent), labor: centsToInputText(data.laborHourlyRateCents) });
  }, [data]);

  const payload = () => ({
    vatPercent: numOrNaN(parseDecimal(form.vat)),
    marginPercent: numOrNaN(parseDecimal(form.margin)),
    laborHourlyRateCents: numOrNaN(eurosTextToCents(form.labor)),
  });

  const example = useMemo(() => {
    const p = payload();
    if (Number.isNaN(p.vatPercent) || Number.isNaN(p.marginPercent) || p.marginPercent < 0 || p.marginPercent >= 100 || p.vatPercent < 0) return null;
    // Exemplo ilustrativo (as sugestões dos produtos são sempre calculadas pelo backend).
    const without = 10 / (1 - p.marginPercent / 100);
    return { without: Math.round(without * 100), with: Math.round(without * (1 + p.vatPercent / 100) * 100) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const mutation = useMutation({
    mutationFn: api.settings.update,
    onSuccess: (r) => {
      qc.setQueryData(keys.settings, r);
      toast.success('Configuração guardada. Aplica-se aos novos registos.');
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = payload();
    const { errors: errs } = validate(salesSettingsInputSchema, b);
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  const dirty =
    !!data &&
    (parseDecimal(form.vat) !== data.vatPercent || parseDecimal(form.margin) !== data.marginPercent || eurosTextToCents(form.labor) !== data.laborHourlyRateCents);

  return (
    <>
      <PageHeader
        title="Venda"
        subtitle="Parâmetros usados para calcular a sugestão de venda de novos produtos. Os produtos já registados mantêm os valores com que foram criados."
      />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && (
        <Box component="form" onSubmit={submit} noValidate sx={{ maxWidth: 840 }}>
          <Card sx={{ p: { xs: 2.5, md: 3 } }}>
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <DecimalField
                label="IVA (%)"
                value={form.vat}
                onChange={(e) => setForm((f) => ({ ...f, vat: e.target.value }))}
                error={!!errors.vatPercent}
                helperText={errors.vatPercent ?? 'Aplicado sobre o preço sem IVA para obter o preço sugerido final.'}
              />
              <DecimalField
                label="Margem (% do preço de venda)"
                value={form.margin}
                onChange={(e) => setForm((f) => ({ ...f, margin: e.target.value }))}
                error={!!errors.marginPercent}
                helperText={errors.marginPercent ?? 'Percentagem do preço de venda. Uma margem de 10% significa custo total ÷ (1 − 0,10), e não custo × 1,10.'}
              />
              <DecimalField
                label="Mão de obra (€/h)"
                value={form.labor}
                onChange={(e) => setForm((f) => ({ ...f, labor: e.target.value }))}
                error={!!errors.laborHourlyRateCents}
                helperText={errors.laborHourlyRateCents ?? 'Valor por hora aplicado aos minutos de mão de obra de cada produto.'}
              />
              <Box sx={{ bgcolor: tokens.surfaceMuted, borderRadius: 2.5, p: 2 }} aria-live="polite">
                <Typography variant="overline" component="div">
                  Exemplo com 10,00 € de custo
                </Typography>
                {example ? (
                  <Stack spacing={0.5} sx={{ mt: 1 }}>
                    <Typography variant="body2">
                      Sugestão sem IVA: <b className="tabular">{formatCents(example.without)}</b>
                    </Typography>
                    <Typography variant="body2">
                      Com IVA: <b className="tabular">{formatCents(example.with)}</b>
                    </Typography>
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Valores inválidos.
                  </Typography>
                )}
              </Box>
            </Box>
          </Card>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2.5, alignItems: { sm: 'center' } }}>
            <Button type="submit" variant="contained" startIcon={<SaveOutlined />} disabled={mutation.isPending || !dirty} size="large">
              {mutation.isPending ? 'A guardar…' : 'Guardar configuração'}
            </Button>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'text.secondary' }}>
              <InfoOutlined sx={{ fontSize: 18 }} />
              <Typography variant="body2">Aplica-se apenas a novos registos. Última alteração: {formatDateTime(data.updatedAt)}.</Typography>
            </Stack>
          </Stack>
        </Box>
      )}
    </>
  );
}
