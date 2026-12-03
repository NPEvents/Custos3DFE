import CloseRounded from '@mui/icons-material/CloseRounded';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  MOVEMENT_TYPE_LABELS,
  filamentCreateSchema,
  filamentUpdateSchema,
  stockMovementInputSchema,
  type FilamentDto,
} from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { ColorPicker, FILAMENT_COLORS } from '../../components/color';
import { useToast } from '../../components/toast';
import { DecimalField, FormField, LoadingState } from '../../components/ui';
import { keys, useMovements } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, decimalOr, eurosTextToCents, formatDateTime, formatGrams, formatNumber, parseDecimal, toInputText } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';

export function DialogShell({
  open,
  onClose,
  title,
  subtitle,
  busy,
  children,
  actions,
  onSubmit,
  maxWidth = 'sm',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  busy?: boolean;
  children: ReactNode;
  actions?: ReactNode;
  onSubmit?: (e: React.FormEvent) => void;
  maxWidth?: 'xs' | 'sm' | 'md';
}) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth={maxWidth} fullWidth fullScreen={fullScreen} aria-labelledby="dlg-title">
      <Box component={onSubmit ? 'form' : 'div'} onSubmit={onSubmit} noValidate>
        <DialogTitle id="dlg-title" sx={{ pr: 6 }}>
          {title}
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontWeight: 400 }}>
              {subtitle}
            </Typography>
          )}
          <IconButton onClick={onClose} aria-label="Fechar" sx={{ position: 'absolute', right: 12, top: 12 }}>
            <CloseRounded />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>{children}</DialogContent>
        {actions && <DialogActions sx={{ px: 3, pb: 3, pt: 1 }}>{actions}</DialogActions>}
      </Box>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Criar / editar bobina
// ---------------------------------------------------------------------------

type SpoolForm = {
  name: string;
  brand: string;
  materialType: string;
  color: string;
  colorHex: string | null;
  pricePerKg: string;
  efficiencyFactor: string;
  initialWeight: string;
  lowStockThreshold: string;
  isActive: boolean;
};

const emptySpool: SpoolForm = {
  name: '',
  brand: '',
  materialType: '',
  color: '',
  colorHex: null,
  pricePerKg: '',
  efficiencyFactor: '',
  initialWeight: '',
  lowStockThreshold: '',
  isActive: true,
};

export function FilamentDialog({ open, filament, onClose }: { open: boolean; filament: FilamentDto | null; onClose: () => void }) {
  const [form, setForm] = useState<SpoolForm>(emptySpool);
  const [errors, setErrors] = useState<FieldErrors>({});
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      filament
        ? {
            name: filament.name,
            brand: filament.brand ?? '',
            materialType: filament.materialType ?? '',
            color: filament.color ?? '',
            colorHex: filament.colorHex,
            pricePerKg: centsToInputText(filament.pricePerKgCents),
            efficiencyFactor: toInputText(filament.efficiencyFactor),
            initialWeight: toInputText(filament.initialWeightGrams),
            lowStockThreshold: toInputText(filament.lowStockThresholdGrams),
            isActive: filament.isActive,
          }
        : emptySpool,
    );
  }, [open, filament]);

  const payload = () => ({
    name: form.name,
    brand: form.brand || null,
    materialType: form.materialType || null,
    color: form.color || null,
    colorHex: form.colorHex,
    pricePerKgCents: numOrNaN(eurosTextToCents(form.pricePerKg)),
    efficiencyFactor: decimalOr(form.efficiencyFactor, 1.1),
    lowStockThresholdGrams: decimalOr(form.lowStockThreshold, 100),
    isActive: form.isActive,
    ...(filament ? {} : { initialWeightGrams: decimalOr(form.initialWeight, 1000) }),
  });

  const mutation = useMutation({
    mutationFn: (b: ReturnType<typeof payload>) =>
      filament ? api.filaments.update(filament.id, b) : api.filaments.create(b as Parameters<typeof api.filaments.create>[0]),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.filaments });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.success(filament ? 'Bobina atualizada.' : 'Bobina criada.');
      onClose();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = payload();
    const { errors: errs } = validate(filament ? filamentUpdateSchema : filamentCreateSchema, b);
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  const f = (key: keyof SpoolForm, apiKey: string = key, help?: string) => ({
    name: key,
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((s) => ({ ...s, [key]: e.target.value })),
    error: !!errors[apiKey],
    helperText: errors[apiKey] ?? help,
  });

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      title={filament ? 'Editar bobina' : 'Nova bobina'}
      subtitle="Cada bobina é um registo individual, com o seu próprio stock."
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A guardar…' : filament ? 'Guardar alterações' : 'Criar bobina'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5}>
        <FormField label="Nome / designação" placeholder="Ex.: PLA Preto — Bobina 1" autoFocus {...f('name')} />
        <ColorPicker
          value={form.colorHex}
          error={errors.colorHex}
          onChange={(hex) => setForm((s) => ({ ...s, colorHex: hex }))}
          onPickName={(name) =>
            setForm((s) => (!s.color || FILAMENT_COLORS.some((c) => c.name === s.color) ? { ...s, color: name } : s))
          }
        />
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <FormField label="Marca (opcional)" placeholder="Ex.: Prusament" {...f('brand')} />
          <FormField label="Material (opcional)" placeholder="PLA, PETG…" {...f('materialType')} />
          <FormField label="Nome da cor (opcional)" placeholder="Preto" {...f('color')} />
          <DecimalField label="Preço por kg (€)" placeholder="10,00" {...f('pricePerKg', 'pricePerKgCents')} />
          <DecimalField label="Fator de eficiência" placeholder="1,1" {...f('efficiencyFactor', 'efficiencyFactor', 'Multiplicador aplicado ao custo (ex.: 1,1)')} />
          <DecimalField
            label="Peso inicial (g)"
            placeholder="1000"
            disabled={!!filament}
            {...f('initialWeight', 'initialWeightGrams', filament ? 'Para corrigir o stock, registe um movimento.' : undefined)}
          />
          <DecimalField label="Aviso de stock baixo (g)" placeholder="100" {...f('lowStockThreshold', 'lowStockThresholdGrams', 'Abaixo deste valor a bobina é sinalizada')} />
        </Box>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1, borderRadius: 2.5, border: `1px solid ${tokens.border}`, bgcolor: 'background.paper' }}>
          <Typography component="label" htmlFor="spool-active" variant="body2">
            Bobina ativa
          </Typography>
          <Switch id="spool-active" checked={form.isActive} onChange={(e) => setForm((s) => ({ ...s, isActive: e.target.checked }))} />
        </Stack>
      </Stack>
    </DialogShell>
  );
}

// ---------------------------------------------------------------------------
// Movimento manual de stock
// ---------------------------------------------------------------------------

export const movementOptions = [
  { value: 'in', label: 'Entrada de stock', type: 'manual_in' as const, sign: 1 },
  { value: 'remove', label: 'Ajuste — retirar stock', type: 'manual_adjustment' as const, sign: -1 },
  { value: 'add', label: 'Ajuste — adicionar stock', type: 'manual_adjustment' as const, sign: 1 },
];

export function StockMovementDialog({ filament, onClose }: { filament: FilamentDto | null; onClose: () => void }) {
  const [kind, setKind] = useState('in');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const qc = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    if (filament) {
      setKind('in');
      setQty('');
      setReason('');
      setErrors({});
    }
  }, [filament]);

  const mutation = useMutation({
    mutationFn: (b: { movementType: 'manual_in' | 'manual_adjustment'; quantityGrams: number; reason: string }) => api.filaments.addMovement(filament!.id, b),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.filaments });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.success('Movimento registado.');
      onClose();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const opt = movementOptions.find((o) => o.value === kind)!;
    const n = parseDecimal(qty);
    const errs: FieldErrors = {};
    if (n === null || Number.isNaN(n) || n <= 0) errs.quantityGrams = 'Indique uma quantidade positiva em gramas.';
    const b = { movementType: opt.type, quantityGrams: (n ?? 0) * opt.sign, reason };
    if (!errs.quantityGrams) Object.assign(errs, validate(stockMovementInputSchema, b).errors);
    if (!errs.quantityGrams && opt.sign < 0 && filament && (n ?? 0) > filament.currentStockGrams)
      errs.quantityGrams = `Não pode retirar mais do que o stock atual (${formatGrams(filament.currentStockGrams)}).`;
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  return (
    <DialogShell
      open={!!filament}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      maxWidth="xs"
      title="Movimento de stock"
      subtitle={filament && `${filament.name} · stock atual ${formatGrams(filament.currentStockGrams)}`}
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A registar…' : 'Registar movimento'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5}>
        <FormField label="Tipo de movimento" select value={kind} onChange={(e) => setKind(e.target.value)}>
          {movementOptions.map((o) => (
            <MenuItem key={o.value} value={o.value}>
              {o.label}
            </MenuItem>
          ))}
        </FormField>
        <DecimalField
          label="Quantidade (g)"
          placeholder="0"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          error={!!errors.quantityGrams}
          helperText={errors.quantityGrams}
          autoFocus
        />
        <FormField
          label="Motivo"
          placeholder="Ex.: nova bobina recebida, desperdício de impressão…"
          multiline
          minRows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={!!errors.reason}
          helperText={errors.reason ?? 'Obrigatório. Fica registado no histórico.'}
        />
      </Stack>
    </DialogShell>
  );
}

// ---------------------------------------------------------------------------
// Histórico de stock
// ---------------------------------------------------------------------------

export function StockHistoryDialog({ filament, onClose }: { filament: FilamentDto | null; onClose: () => void }) {
  const { data, isLoading } = useMovements(filament?.id ?? null);
  return (
    <DialogShell open={!!filament} onClose={onClose} title="Histórico de stock" subtitle={filament?.name}>
      {isLoading && <LoadingState />}
      {data && (
        <Stack divider={<Divider />} sx={{ pb: 1 }}>
          {data.map((m) => {
            const positive = m.quantityGrams > 0;
            const detail = m.productName ? `${m.reason ?? MOVEMENT_TYPE_LABELS[m.movementType]} — ${m.productName}` : m.reason;
            return (
              <Stack key={m.id} direction="row" sx={{ justifyContent: 'space-between', py: 1.5, gap: 2 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 500 }}>{MOVEMENT_TYPE_LABELS[m.movementType]}</Typography>
                  {detail && (
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                      {detail}
                    </Typography>
                  )}
                  <Typography variant="caption">{formatDateTime(m.createdAt)}</Typography>
                </Box>
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Typography className="tabular" sx={{ fontWeight: 600, color: positive ? 'success.main' : 'error.main' }}>
                    {positive ? '+' : '−'}
                    {formatNumber(Math.abs(m.quantityGrams))} g
                  </Typography>
                  <Typography variant="caption" className="tabular">
                    saldo {formatGrams(m.balanceAfterGrams)}
                  </Typography>
                </Box>
              </Stack>
            );
          })}
        </Stack>
      )}
    </DialogShell>
  );
}
