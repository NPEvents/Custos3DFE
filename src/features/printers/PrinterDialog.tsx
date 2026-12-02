import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Stack, Switch, Typography, useMediaQuery, useTheme } from '@mui/material';
import { printerInputSchema, type PrinterDto } from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useToast } from '../../components/toast';
import { DecimalField, FormField } from '../../components/ui';
import { keys } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsOr, centsToInputText, decimalOr, eurosTextToCents, formatPerHour, parseDecimal, toInputText } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';

type Form = Record<
  'name' | 'purchasePrice' | 'initialExtraCost' | 'lifespanYears' | 'uptimePercent' | 'annualMaintenance' | 'powerWatts' | 'electricityPricePerKwh' | 'bufferFactor',
  string
> & { isActive: boolean };

/** Valores usados quando o campo fica vazio (são os que aparecem como placeholder). */
const DEFAULTS = {
  initialExtraCostCents: 0,
  lifespanYears: 3,
  uptimePercent: 15,
  annualMaintenanceCents: 0,
  powerWatts: 0,
  electricityPricePerKwh: 0.16,
  bufferFactor: 1.3,
};

const empty: Form = {
  name: '',
  purchasePrice: '',
  initialExtraCost: '',
  lifespanYears: '',
  uptimePercent: '',
  annualMaintenance: '',
  powerWatts: '',
  electricityPricePerKwh: '',
  bufferFactor: '',
  isActive: true,
};

const fromDto = (p: PrinterDto): Form => ({
  name: p.name,
  purchasePrice: centsToInputText(p.purchasePriceCents),
  initialExtraCost: centsToInputText(p.initialExtraCostCents),
  lifespanYears: toInputText(p.lifespanYears),
  uptimePercent: toInputText(p.uptimePercent),
  annualMaintenance: centsToInputText(p.annualMaintenanceCents),
  powerWatts: toInputText(p.powerWatts),
  electricityPricePerKwh: toInputText(p.electricityPricePerKwh),
  bufferFactor: toInputText(p.bufferFactor),
  isActive: p.isActive,
});

function toPayload(f: Form) {
  return {
    name: f.name,
    purchasePriceCents: numOrNaN(eurosTextToCents(f.purchasePrice)),
    initialExtraCostCents: centsOr(f.initialExtraCost, DEFAULTS.initialExtraCostCents),
    lifespanYears: decimalOr(f.lifespanYears, DEFAULTS.lifespanYears),
    uptimePercent: decimalOr(f.uptimePercent, DEFAULTS.uptimePercent),
    annualMaintenanceCents: centsOr(f.annualMaintenance, DEFAULTS.annualMaintenanceCents),
    powerWatts: decimalOr(f.powerWatts, DEFAULTS.powerWatts),
    electricityPricePerKwh: decimalOr(f.electricityPricePerKwh, DEFAULTS.electricityPricePerKwh),
    bufferFactor: decimalOr(f.bufferFactor, DEFAULTS.bufferFactor),
    isActive: f.isActive,
  };
}

export function PrinterDialog({ open, printer, onClose }: { open: boolean; printer: PrinterDto | null; onClose: () => void }) {
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();
  const qc = useQueryClient();
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));

  useEffect(() => {
    if (open) {
      setForm(printer ? fromDto(printer) : empty);
      setErrors({});
    }
  }, [open, printer]);

  // Pré-visualização do custo/hora calculada pelo backend (debounce + cancelamento).
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const p = { ...toPayload(form), name: form.name || '—' };
    const { errors: errs } = validate(printerInputSchema, p);
    if (Object.keys(errs).some((k) => k !== 'name')) {
      setPreview(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api.printers
        .previewCost(p, ctrl.signal)
        .then((r) => setPreview(r.machineCostPerHour))
        .catch((e) => (e as Error).name !== 'AbortError' && setPreview(null));
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [form, open]);

  const mutation = useMutation({
    mutationFn: (payload: ReturnType<typeof toPayload>) => (printer ? api.printers.update(printer.id, payload) : api.printers.create(payload)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.printers });
      toast.success(printer ? 'Impressora atualizada.' : 'Impressora criada.');
      onClose();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = toPayload(form);
    const { errors: errs } = validate(printerInputSchema, payload);
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(payload);
  };

  const field = (key: keyof Form, apiKey: string = key) => ({
    name: key,
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
    error: !!errors[apiKey],
    helperText: errors[apiKey],
  });

  const helper = (key: keyof Form, apiKey: string, text: string) => {
    const f = field(key, apiKey);
    return { ...f, helperText: f.helperText ?? text };
  };

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : onClose} maxWidth="sm" fullWidth fullScreen={fullScreen} aria-labelledby="printer-dialog-title">
      <Box component="form" onSubmit={submit} noValidate>
        <DialogTitle id="printer-dialog-title" sx={{ pr: 6 }}>
          {printer ? 'Editar impressora' : 'Nova impressora'}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontWeight: 400 }}>
            O custo máquina/hora é calculado a partir destes parâmetros e guardado em cada produto.
          </Typography>
          <IconButton onClick={onClose} aria-label="Fechar" sx={{ position: 'absolute', right: 12, top: 12 }}>
            <CloseRounded />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <Stack spacing={2.5}>
            <FormField label="Nome" placeholder="Ex.: Bambu Lab P1S" autoFocus {...field('name')} />
            <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <DecimalField label="Preço da impressora (€)" placeholder="400" {...field('purchasePrice', 'purchasePriceCents')} />
              <DecimalField label="Custo extra inicial (€)" placeholder="0" {...helper('initialExtraCost', 'initialExtraCostCents', 'Mods, hotend, acessórios')} />
              <DecimalField label="Vida útil (anos)" placeholder="3" {...field('lifespanYears')} />
              <DecimalField label="Uptime anual (%)" placeholder="15" {...helper('uptimePercent', 'uptimePercent', 'Percentagem de tempo em produção, ex.: 15')} />
              <DecimalField label="Manutenção anual (€)" placeholder="0" {...field('annualMaintenance', 'annualMaintenanceCents')} />
              <DecimalField label="Potência (W)" placeholder="0" {...field('powerWatts')} />
              <DecimalField label="Preço eletricidade (€/kWh)" placeholder="0,16" {...field('electricityPricePerKwh')} />
              <DecimalField label="Fator buffer (paragens)" placeholder="1,3" {...helper('bufferFactor', 'bufferFactor', 'Multiplicador para paragens, ex.: 1,3')} />
            </Box>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', p: 2.25, borderRadius: 3, border: `1px solid ${tokens.border}`, bgcolor: tokens.surfaceMuted }}
            >
              <Box>
                <Typography variant="overline" component="div">
                  Custo máquina/hora
                </Typography>
                <Typography className="tabular" sx={{ fontSize: '1.5rem', fontWeight: 600 }} aria-live="polite">
                  {preview === null ? '—' : formatPerHour(preview)}
                </Typography>
              </Box>
              <FormControlLabel
                control={<Switch checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />}
                label="Ativa"
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, pt: 1 }}>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A guardar…' : printer ? 'Guardar alterações' : 'Criar impressora'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
