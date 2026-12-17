import CloseRounded from '@mui/icons-material/CloseRounded';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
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
  catalogSpoolName,
  filamentCreateSchema,
  filamentUpdateSchema,
  findCatalogColor,
  stockMovementInputSchema,
  type CatalogColor,
  type FilamentDto,
} from '../../contract';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FilamentColorPicker } from '../../components/color';
import { PersonSplitField, divideEquallyCents, draftFromRefs, splitsSum, type SplitDraft } from '../../components/PersonSplitField';
import { usePersons } from '../../hooks/queries';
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
  colorCode: string | null;
  quantity: string;
  pricePerKg: string;
  efficiencyFactor: string;
  initialWeight: string;
  lowStockThreshold: string;
  isActive: boolean;
};

const emptySpool: SpoolForm = {
  name: '',
  colorCode: null,
  quantity: '',
  pricePerKg: '',
  efficiencyFactor: '',
  initialWeight: '',
  lowStockThreshold: '',
  isActive: true,
};

export function FilamentDialog({ open, filament, onClose }: { open: boolean; filament: FilamentDto | null; onClose: () => void }) {
  const [form, setForm] = useState<SpoolForm>(emptySpool);
  const [paidBy, setPaidBy] = useState<SplitDraft[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [keepOpen, setKeepOpen] = useState(false);
  const [createdCount, setCreatedCount] = useState(0);
  const qc = useQueryClient();
  const toast = useToast();
  const color = findCatalogColor(form.colorCode);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setKeepOpen(false);
    setCreatedCount(0);
    setPaidBy(filament ? draftFromRefs(filament.paidBy) : []);
    setForm(
      filament
        ? {
            name: filament.name,
            colorCode: filament.colorCode,
            quantity: '',
            pricePerKg: centsToInputText(filament.pricePerKgCents),
            efficiencyFactor: toInputText(filament.efficiencyFactor),
            initialWeight: toInputText(filament.initialWeightGrams),
            lowStockThreshold: toInputText(filament.lowStockThresholdGrams),
            isActive: filament.isActive,
          }
        : emptySpool,
    );
  }, [open, filament]);

  const quantity = decimalOr(form.quantity, 1);
  const pickColor = (next: CatalogColor) => {
    setErrors(({ colorCode: _, ...rest }) => rest);
    setForm((s) => {
      // Ao editar, um nome automático («PLA Matte Plum — Bobina 2») acompanha a nova cor; um nome escrito à mão fica.
      const prev = findCatalogColor(s.colorCode);
      const auto = prev && catalogSpoolName(prev);
      const follows = auto && (s.name === auto || s.name.startsWith(`${auto} — Bobina `));
      return { ...s, colorCode: next.code, name: follows ? catalogSpoolName(next) + s.name.slice(auto.length) : s.name };
    });
  };

  const payload = () => ({
    // Nome vazio = nome automático (tipo + cor).
    name: form.name.trim() || (color ? catalogSpoolName(color) : (filament?.name ?? '')),
    colorCode: form.colorCode,
    // Só contam para bobinas anteriores ao catálogo: com código, o servidor usa os dados do catálogo.
    brand: filament?.brand ?? null,
    materialType: filament?.materialType ?? null,
    color: filament?.color ?? null,
    colorHex: filament?.colorHex ?? null,
    pricePerKgCents: numOrNaN(eurosTextToCents(form.pricePerKg)),
    efficiencyFactor: decimalOr(form.efficiencyFactor, 1.1),
    lowStockThresholdGrams: decimalOr(form.lowStockThreshold, 100),
    isActive: form.isActive,
    paidBy,
    ...(filament ? {} : { initialWeightGrams: decimalOr(form.initialWeight, 1000) }),
  });

  // Total pago pela bobina: preço por kg × peso inicial (o peso inicial só se edita ao criar)
  const weightGrams = filament ? filament.initialWeightGrams : decimalOr(form.initialWeight, 1000);
  const priceCents = eurosTextToCents(form.pricePerKg);
  const totalCents = priceCents !== null && Number.isFinite(priceCents) && priceCents >= 0 && weightGrams > 0 ? Math.round((priceCents * weightGrams) / 1000) : null;
  const setPrice = (value: string) => {
    setForm((s) => ({ ...s, pricePerKg: value }));
    const cents = eurosTextToCents(value);
    if (cents !== null && Number.isFinite(cents) && cents >= 0 && weightGrams > 0 && paidBy.length > 0) {
      setPaidBy(divideEquallyCents(Math.round((cents * weightGrams) / 1000), paidBy.map((p) => p.personId)));
    }
  };

  const mutation = useMutation({
    mutationFn: async (b: ReturnType<typeof payload>) => {
      if (filament) {
        await api.filaments.update(filament.id, b);
        return 0;
      }
      return (await api.filaments.bulkCreate({ items: [{ ...b, quantity }] })).created;
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: keys.filaments });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.success(filament ? 'Bobina atualizada.' : created === 1 ? 'Bobina criada.' : `${created} bobinas criadas.`);
      if (filament || !keepOpen) return onClose();
      // Continuar a criar: mantém o tipo, o preço e os restantes valores; limpa só o que muda de cor para cor.
      setCreatedCount((n) => n + created);
      setForm((s) => ({ ...s, name: '', colorCode: null, quantity: '' }));
      topRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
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
    if (!filament) {
      if (!form.colorCode) {
        errs.colorCode = 'Escolha o tipo e a cor da bobina.';
        delete errs.name;
      }
      if (!(quantity >= 1 && quantity <= 50)) errs.quantity = 'Entre 1 e 50 bobinas.';
    }
    // O preço não tem valor por omissão: vazio é sempre um erro claro
    if (!form.pricePerKg.trim()) errs.pricePerKgCents = 'Obrigatório: indique o preço por kg.';
    if (totalCents !== null && b.paidBy.length > 0 && splitsSum(b.paidBy) !== totalCents) errs.paidBy = 'A soma dos valores por pessoa tem de ser igual ao valor da bobina.';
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
      subtitle={
        createdCount > 0
          ? `${createdCount === 1 ? '1 bobina criada' : `${createdCount} bobinas criadas`}. Escolha a próxima cor ou feche.`
          : 'Cada bobina é um registo individual, com o seu próprio stock.'
      }
      actions={
        <>
          {!filament && (
            <FormControlLabel
              sx={{ mr: 'auto' }}
              control={<Checkbox size="small" checked={keepOpen} onChange={(e) => setKeepOpen(e.target.checked)} />}
              label={<Typography variant="body2">Continuar a criar bobinas</Typography>}
            />
          )}
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            {createdCount > 0 ? 'Fechar' : 'Cancelar'}
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A guardar…' : filament ? 'Guardar alterações' : quantity > 1 ? `Criar ${quantity} bobinas` : 'Criar bobina'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5}>
        <Box ref={topRef}>
          <FilamentColorPicker
            value={form.colorCode}
            error={errors.colorCode}
            onChange={pickColor}
            current={
              filament && !filament.colorCode
                ? { hex: filament.colorHex, label: [filament.materialType, filament.color, filament.brand].filter(Boolean).join(' · ') || 'sem cor' }
                : undefined
            }
          />
        </Box>
        <FormField label="Nome / designação (opcional)" placeholder={color ? catalogSpoolName(color) : (filament?.name ?? 'Automático: tipo e cor')} {...f('name')} />
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          {!filament && (
            <FormField
              label="Quantidade de bobinas"
              placeholder="1"
              {...f('quantity', 'quantity', 'Com mais de uma, são numeradas automaticamente')}
              onChange={(e) => setForm((s) => ({ ...s, quantity: e.target.value.replace(/\D/g, '') }))}
              slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'off' } }}
            />
          )}
          <DecimalField label="Preço por kg (€)" placeholder="Ex.: 18,00" {...f('pricePerKg', 'pricePerKgCents', 'Obrigatório.')} onChange={(e) => setPrice(e.target.value)} />
          <DecimalField label="Fator de eficiência" placeholder="1,1" {...f('efficiencyFactor', 'efficiencyFactor', 'Multiplicador aplicado ao custo (ex.: 1,1)')} />
          <DecimalField
            label="Peso inicial (g)"
            placeholder="1000"
            disabled={!!filament}
            {...f('initialWeight', 'initialWeightGrams', filament ? 'Para corrigir o stock, registe um movimento.' : undefined)}
          />
          <DecimalField label="Aviso de stock baixo (g)" placeholder="100" {...f('lowStockThreshold', 'lowStockThresholdGrams', 'Abaixo deste valor a bobina é sinalizada')} />
        </Box>
        <PersonSplitField
          label="Quem pagou a bobina"
          totalCents={totalCents}
          splits={paidBy}
          onChange={setPaidBy}
          error={errors.paidBy}
          hint={
            totalCents !== null
              ? `Valor da bobina: ${formatNumber(totalCents / 100, 2, 2)} € (preço por kg × peso inicial). Escolha uma ou várias pessoas e divida por elas.`
              : 'Preencha o preço por kg para o valor ser dividido automaticamente.'
          }
        />
        {filament && (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1, borderRadius: 2.5, border: `1px solid ${tokens.border}`, bgcolor: 'background.paper' }}>
          <Typography component="label" htmlFor="spool-active" variant="body2">
            Bobina concluída
            <Typography variant="caption" component="span" sx={{ display: 'block' }}>
              O stock passa a 0 g. Se a reabrir, volta ao que tinha.
            </Typography>
          </Typography>
          <Switch id="spool-active" checked={!form.isActive} onChange={(e) => setForm((s) => ({ ...s, isActive: !e.target.checked }))} />
        </Stack>
        )}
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
    <DialogShell open={!!filament} onClose={onClose} title="Histórico de stock" subtitle={filament && (filament.isActive ? filament.name : `${filament.name} · concluída, stock atual 0 g`)}>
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
                      {m.orderId ? (
                        <Link to={`/encomendas/${m.orderId}`} onClick={onClose} style={{ color: 'inherit' }}>
                          {detail}
                        </Link>
                      ) : (
                        detail
                      )}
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
