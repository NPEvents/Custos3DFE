import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Stack, Switch, Typography, useMediaQuery, useTheme } from '@mui/material';
import { computeMachineCostPerHour, printerInputSchema, printerParamsFromInput, type PrinterDto } from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { PersonSplitField, divideEquallyCents, draftFromRefs, splitsSum, type SplitDraft } from '../../components/PersonSplitField';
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
  const [paidBy, setPaidBy] = useState<SplitDraft[]>([]);
  const [electricityPaidBy, setElectricityPaidBy] = useState<SplitDraft[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();
  const qc = useQueryClient();
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));

  useEffect(() => {
    if (open) {
      setForm(printer ? fromDto(printer) : empty);
      setPaidBy(printer ? draftFromRefs(printer.paidBy) : []);
      setElectricityPaidBy(printer ? draftFromRefs(printer.electricityPaidBy) : []);
      setErrors({});
    }
  }, [open, printer]);

  // Valor da compra da máquina (preço + extras iniciais) e quantas pessoas a dividem
  const purchaseCents = (() => {
    const price = eurosTextToCents(form.purchasePrice);
    const extra = centsOr(form.initialExtraCost, DEFAULTS.initialExtraCostCents);
    return price !== null && Number.isFinite(price) && Number.isFinite(extra) ? price + extra : null;
  })();
  const setPurchasePrice = (value: string) => {
    setForm((f) => ({ ...f, purchasePrice: value }));
    const price = eurosTextToCents(value);
    const extra = centsOr(form.initialExtraCost, DEFAULTS.initialExtraCostCents);
    if (price !== null && Number.isFinite(price) && Number.isFinite(extra) && paidBy.length > 0) setPaidBy(divideEquallyCents(price + extra, paidBy.map((p) => p.personId)));
  };

  // Pré-visualização do custo/hora calculada aqui, com as fórmulas do backend (sem pedidos à API).
  const preview = useMemo(() => {
    if (!open) return null;
    const { data } = validate(printerInputSchema, { ...toPayload(form), name: form.name || '—' });
    return data ? computeMachineCostPerHour(printerParamsFromInput(data)) : null;
  }, [form, open]);

  const mutation = useMutation({
    mutationFn: (payload: ReturnType<typeof toPayload> & { paidBy: SplitDraft[]; electricityPaidBy: SplitDraft[] }) => (printer ? api.printers.update(printer.id, payload) : api.printers.create(payload)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.printers });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      qc.invalidateQueries({ queryKey: keys.persons });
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
    const payload = { ...toPayload(form), paidBy, electricityPaidBy };
    const { errors: errs } = validate(printerInputSchema, payload);
    if (purchaseCents !== null && paidBy.length > 0 && splitsSum(paidBy) !== purchaseCents) errs.paidBy = 'A soma dos valores por pessoa tem de ser igual ao valor da máquina.';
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
              <DecimalField label="Preço da impressora (€)" placeholder="400" {...field('purchasePrice', 'purchasePriceCents')} onChange={(e) => setPurchasePrice(e.target.value)} />
              <DecimalField label="Custo extra inicial (€)" placeholder="0" {...helper('initialExtraCost', 'initialExtraCostCents', 'Mods, hotend, acessórios')} />
              <DecimalField label="Vida útil (anos)" placeholder="3" {...field('lifespanYears')} />
              <DecimalField label="Uptime anual (%)" placeholder="15" {...helper('uptimePercent', 'uptimePercent', 'Percentagem de tempo em produção, ex.: 15')} />
              <DecimalField label="Manutenção anual (€)" placeholder="0" {...field('annualMaintenance', 'annualMaintenanceCents')} />
              <DecimalField label="Potência (W)" placeholder="0" {...field('powerWatts')} />
              <DecimalField label="Preço eletricidade (€/kWh)" placeholder="0,16" {...field('electricityPricePerKwh')} />
              <DecimalField label="Fator buffer (paragens)" placeholder="1,3" {...helper('bufferFactor', 'bufferFactor', 'Multiplicador para paragens, ex.: 1,3')} />
            </Box>
            <PersonSplitField
              label="Quem pagou a máquina"
              totalCents={purchaseCents}
              splits={paidBy}
              onChange={setPaidBy}
              error={errors.paidBy}
              hint="Preço da impressora + custo extra inicial. Escolha uma ou várias pessoas e divida por elas."
            />
            <PersonSplitField
              label="Quem paga a eletricidade desta máquina"
              mode="share"
              totalCents={null}
              splits={electricityPaidBy}
              onChange={setElectricityPaidBy}
              error={errors.electricityPaidBy}
              hint="Escolha uma ou várias pessoas e em quantas partes cada uma paga (ex.: 2 partes + 1 parte = 2/3 e 1/3). A eletricidade estimada de cada produção é repartida por essas partes."
            />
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
