import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import AutorenewRounded from '@mui/icons-material/AutorenewRounded';
import { Alert, Box, Button, Card, MenuItem, Stack, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import {
  PRINT_STATUS_LABELS,
  PRINT_STATUSES,
  productInputSchema,
  type FilamentDto,
  type PrintStatus,
  type ProductDto,
  type ProductPreviewDto,
} from '../../contract';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ColorDot } from '../../components/color';
import { statusColors, statusIcon } from '../../components/status';
import { useToast } from '../../components/toast';
import { DecimalField, ErrorState, FormField, InfoBox, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { useApplyProduct, useFilaments, useInvalidateAll, usePrinters, useProduct } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsOr, centsToInputText, eurosTextToCents, formatCents, formatDuration, formatFactor, formatGrams, formatPerHour, parseDecimal, toInputText } from '../../lib/format';
import { api, ApiError, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { CalcSummary } from './CalcSummary';
import { ExtrasField, extraQty, type ExtraLine } from './ExtrasField';
import { ImageField } from './ImageField';

interface Form {
  name: string;
  spoolId: string;
  printerId: string;
  grams: string;
  hours: string;
  minutes: string;
  additional: string;
  laborMinutes: string;
  status: PrintStatus;
  salePrice: string;
  notes: string;
  imageRef: string;
  modelUrl: string;
  extras: ExtraLine[];
}

const emptyForm: Form = {
  name: '',
  spoolId: '',
  printerId: '',
  grams: '',
  hours: '',
  minutes: '',
  additional: '',
  laborMinutes: '',
  status: 'pending',
  salePrice: '',
  notes: '',
  imageRef: '',
  modelUrl: '',
  extras: [],
};

const fromProduct = (p: ProductDto): Form => ({
  name: p.name,
  spoolId: p.spool.id,
  printerId: p.printer.id,
  grams: toInputText(p.filamentGrams),
  hours: String(p.printHours),
  minutes: String(p.printMinutes),
  additional: centsToInputText(p.additionalCostCents),
  laborMinutes: String(p.laborMinutes),
  status: p.printStatus,
  salePrice: centsToInputText(p.actualSalePriceCents),
  notes: p.notes ?? '',
  imageRef: p.imageRef ?? '',
  modelUrl: p.modelUrl ?? '',
  extras: p.extras.map((e) => ({ ...e, quantity: toInputText(e.quantity) })),
});

const int = (s: string) => {
  const n = parseDecimal(s);
  return n === null ? 0 : Number.isInteger(n) ? n : Number.NaN;
};

function toPayload(f: Form) {
  const sale = eurosTextToCents(f.salePrice);
  return {
    name: f.name,
    spoolId: f.spoolId,
    printerId: f.printerId,
    filamentGrams: numOrNaN(parseDecimal(f.grams)),
    printHours: int(f.hours),
    printMinutes: int(f.minutes),
    additionalCostCents: centsOr(f.additional, 0),
    laborMinutes: int(f.laborMinutes),
    actualSalePriceCents: sale,
    printStatus: f.status,
    notes: f.notes || null,
    imageRef: f.imageRef.trim() || null,
    modelUrl: f.modelUrl.trim() || null,
    extras: f.extras.map((e) => ({ costId: e.costId, quantity: extraQty(e) })),
  };
}

const spoolLabel = (s: FilamentDto) => `${s.name} — ${formatGrams(s.currentStockGrams)}`;

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateAll();
  const applyProduct = useApplyProduct();
  const product = useProduct(id);
  const filaments = useFilaments();
  const printers = usePrinters();

  const [form, setForm] = useState<Form>(emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [recalculate, setRecalculate] = useState(false);
  const [confirmRecalc, setConfirmRecalc] = useState(false);
  const [preview, setPreview] = useState<ProductPreviewDto | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const initialized = useRef(false);

  // Inicialização do formulário (edição: dados do produto; criação: primeira bobina/impressora disponíveis)
  useEffect(() => {
    if (initialized.current) return;
    if (isEdit) {
      if (product.data) {
        setForm(fromProduct(product.data));
        initialized.current = true;
      }
    } else if (filaments.data && printers.data) {
      const spool = filaments.data.find((s) => s.isActive && s.currentStockGrams > 0);
      const printer = printers.data.find((p) => p.isActive);
      setForm((f) => ({ ...f, spoolId: spool?.id ?? '', printerId: printer?.id ?? '' }));
      initialized.current = true;
    }
  }, [isEdit, product.data, filaments.data, printers.data]);

  const original = product.data;
  const spoolOptions = useMemo(
    () => (filaments.data ?? []).filter((s) => s.isActive || s.id === original?.spool.id),
    [filaments.data, original],
  );
  const printerOptions = useMemo(() => (printers.data ?? []).filter((p) => p.isActive || p.id === original?.printer.id), [printers.data, original]);
  const selectedSpool = filaments.data?.find((s) => s.id === form.spoolId);
  const selectedPrinter = printers.data?.find((p) => p.id === form.printerId);

  // Pré-visualização no backend (debounce + cancelamento de pedidos antigos)
  const previewKey = JSON.stringify([form.spoolId, form.printerId, form.grams, form.hours, form.minutes, form.additional, form.laborMinutes, form.salePrice, form.extras, recalculate]);
  useEffect(() => {
    const p = toPayload(form);
    const grams = parseDecimal(form.grams) ?? 0;
    const additional = centsOr(form.additional, 0);
    const sale = p.actualSalePriceCents;
    if (
      !p.spoolId ||
      !p.printerId ||
      Number.isNaN(grams) ||
      grams < 0 ||
      [p.printHours, p.printMinutes, p.laborMinutes].some((n) => Number.isNaN(n) || n < 0) ||
      p.printMinutes > 59 ||
      p.extras.some((x) => !(x.quantity > 0)) ||
      Number.isNaN(additional) ||
      additional < 0 ||
      (sale !== null && (Number.isNaN(sale) || sale < 0))
    ) {
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setPreviewLoading(true);
      api.products
        .preview(
          {
            spoolId: p.spoolId,
            printerId: p.printerId,
            filamentGrams: Math.round(grams * 100) / 100,
            printHours: p.printHours,
            printMinutes: p.printMinutes,
            additionalCostCents: additional,
            extras: p.extras,
            laborMinutes: p.laborMinutes,
            actualSalePriceCents: sale,
            productId: id ?? null,
            recalculate,
          },
          ctrl.signal,
        )
        .then((r) => setPreview(r))
        .catch((e) => {
          if ((e as Error).name !== 'AbortError' && !(e instanceof ApiError && e.status === 400)) setPreview(null);
        })
        .finally(() => !ctrl.signal.aborted && setPreviewLoading(false));
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, id]);

  const grams = parseDecimal(form.grams);
  const exceedsStock = !!preview && grams !== null && !Number.isNaN(grams) && grams > preview.stock.availableGrams;
  const availableGrams = preview?.stock.availableGrams ?? selectedSpool?.currentStockGrams;

  const mutation = useMutation({
    mutationFn: (b: ReturnType<typeof toPayload>) => (isEdit ? api.products.update(id!, { ...b, recalculate }) : api.products.create(b)),
    onSuccess: async (r) => {
      toast.success(isEdit ? 'Alterações guardadas.' : 'Produto criado.');
      await invalidate('none'); // os outros ecrãs recarregam quando forem abertos
      applyProduct(r);
      navigate(`/produtos/${r.id}`, { replace: true });
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mutation.isPending) return;
    const b = toPayload(form);
    const { errors: errs } = validate(productInputSchema, b);
    if (exceedsStock && !errs.filamentGrams) errs.filamentGrams = `Excede o stock disponível (${formatGrams(availableGrams ?? 0)}).`;
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error('Corrija os campos assinalados.');
      return;
    }
    mutation.mutate(b);
  };

  const field = (key: keyof Form, apiKey: string, help?: string) => ({
    name: key,
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
    error: !!errors[apiKey],
    helperText: errors[apiKey] ?? help,
  });

  // ---- estados de carregamento ----
  if ((isEdit && product.isLoading) || filaments.isLoading || printers.isLoading) return <LoadingState />;
  if (isEdit && product.error) return <ErrorState message={errorMessage(product.error)} onRetry={() => product.refetch()} />;
  if (filaments.error || printers.error) return <ErrorState message={errorMessage(filaments.error ?? printers.error)} />;

  const noSpools = !isEdit && !(filaments.data ?? []).some((s) => s.isActive && s.currentStockGrams > 0);
  const noPrinters = !isEdit && !(printers.data ?? []).some((p) => p.isActive);

  const gramsField = field('grams', 'filamentGrams');
  if (exceedsStock && !gramsField.error) {
    gramsField.error = true;
    gramsField.helperText = `Excede o stock disponível (${formatGrams(availableGrams ?? 0)}). Não é possível gravar.`;
  }

  return (
    <>
      <PageHeader
        title={isEdit ? `Editar ${original?.name ?? ''}` : 'Novo produto'}
        subtitle={isEdit ? 'Ao guardar, o consumo de stock é ajustado pela diferença.' : 'Preenche os dados da impressão. Os custos são calculados automaticamente.'}
        actions={
          <Button variant="outlined" startIcon={<ArrowBackRounded />} component={Link} to={isEdit ? `/produtos/${id}` : '/produtos'}>
            {isEdit ? 'Voltar ao detalhe' : 'Voltar'}
          </Button>
        }
      />

      {(noSpools || noPrinters) && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: 3 }}>
          Para registar um produto precisa de pelo menos {noPrinters && <Link to="/parametros/impressoras">uma impressora ativa</Link>}
          {noPrinters && noSpools && ' e '}
          {noSpools && <Link to="/parametros/filamentos">uma bobina ativa com stock</Link>}.
        </Alert>
      )}

      <Box component="form" onSubmit={submit} noValidate sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 400px' }, alignItems: 'start' }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <SectionCard title="Identificação">
            <Stack spacing={2.5}>
              <FormField label="Nome do produto" placeholder="Ex.: Suporte de auscultadores" autoFocus={!isEdit} {...field('name', 'name')} />
              <ImageField
                value={form.imageRef}
                onChange={(v) => setForm((f) => ({ ...f, imageRef: v }))}
                error={errors.imageRef}
              />
              <FormField
                label="Link do modelo (opcional)"
                placeholder="https://makerworld.com/…"
                {...field('modelUrl', 'modelUrl', 'Página do modelo no MakerWorld, Printables, Thingiverse ou outra plataforma.')}
                slotProps={{ htmlInput: { inputMode: 'url', autoComplete: 'off' } }}
              />
            </Stack>
          </SectionCard>

          <SectionCard title="Material" subtitle="A bobina define o preço e o fator de eficiência usados no cálculo.">
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <FormField label="Filamento / bobina" select {...field('spoolId', 'spoolId')} slotProps={{ select: { displayEmpty: true } }}>
                <MenuItem value="" disabled>
                  Selecione uma bobina
                </MenuItem>
                {spoolOptions.map((s) => {
                  const isCurrent = s.id === original?.spool.id;
                  return (
                    <MenuItem key={s.id} value={s.id} disabled={!isCurrent && s.currentStockGrams <= 0}>
                      <Box component="span" sx={{ display: 'inline-flex', mr: 1.25 }}>
                        <ColorDot hex={s.colorHex} />
                      </Box>
                      {spoolLabel(s)}
                      {s.currentStockGrams <= 0 && !isCurrent ? ' (esgotada)' : ''}
                      {!s.isActive ? ' (inativa)' : ''}
                    </MenuItem>
                  );
                })}
              </FormField>
              <DecimalField label="Peso consumido (g)" placeholder="0" {...gramsField} />
            </Box>
            {selectedSpool && (
              <InfoBox>
                <b style={{ color: tokens.text }}>{[selectedSpool.materialType, selectedSpool.color].filter(Boolean).join(' · ') || selectedSpool.name}</b>
                {' · '}
                {formatCents(preview?.parameters.filamentPricePerKgCents ?? selectedSpool.pricePerKgCents)}/kg · fator{' '}
                {formatFactor(preview?.parameters.efficiencyFactor ?? selectedSpool.efficiencyFactor)} ·{' '}
                <b style={{ color: exceedsStock ? tokens.error : tokens.text }}>{formatGrams(availableGrams ?? 0)} disponíveis</b>
              </InfoBox>
            )}
          </SectionCard>

          <SectionCard title="Impressão">
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1.4fr 1fr 1fr' } }}>
              <FormField label="Impressora" select {...field('printerId', 'printerId')} slotProps={{ select: { displayEmpty: true } }}>
                <MenuItem value="" disabled>
                  Selecione uma impressora
                </MenuItem>
                {printerOptions.map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name}
                    {!p.isActive ? ' (inativa)' : ''}
                  </MenuItem>
                ))}
              </FormField>
              <FormField label="Horas" placeholder="0" {...field('hours', 'printHours')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
              <FormField label="Minutos" placeholder="0" {...field('minutes', 'printMinutes', 'Entre 0 e 59')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Duração total: <b style={{ color: tokens.text }}>{formatDuration(Math.max(0, (int(form.hours) || 0) * 60 + (int(form.minutes) || 0)))}</b>
              <Box component="span" sx={{ mx: 1.5 }} />
              Custo máquina/hora:{' '}
              <b style={{ color: tokens.text }}>
                {preview ? formatPerHour(preview.parameters.machineCostPerHour) : selectedPrinter ? formatPerHour(selectedPrinter.machineCostPerHour) : '—'}
              </b>
            </Typography>
          </SectionCard>

          <SectionCard title="Custos adicionais">
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <DecimalField label="Custo adicional (€)" placeholder="0,00" {...field('additional', 'additionalCostCents', 'Valor avulso, que não esteja em Custos')} />
              <FormField
                label="Tempo de mão de obra (min)"
                placeholder="0"
                {...field('laborMinutes', 'laborMinutes', 'Valor/hora definido em Parâmetros → Venda')}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              />
            </Box>
          </SectionCard>

          <SectionCard title="Extras" subtitle="Material dos Custos usado neste produto: saca, vela, argola, cola…">
            <ExtrasField value={form.extras} onChange={(extras) => setForm((f) => ({ ...f, extras }))} useCurrentPrices={recalculate} error={errors.extras} />
          </SectionCard>

          <SectionCard title="Resultado da impressão">
            <ToggleButtonGroup
              exclusive
              value={form.status}
              onChange={(_, v: PrintStatus | null) => v && setForm((f) => ({ ...f, status: v }))}
              aria-label="Estado da impressão"
              sx={{
                flexWrap: 'wrap',
                gap: 1,
                '& .MuiToggleButtonGroup-grouped': { border: `1px solid ${tokens.border} !important`, borderRadius: '10px !important', m: 0 },
              }}
            >
              {PRINT_STATUSES.map((s) => (
                <ToggleButton
                  key={s}
                  value={s}
                  sx={{
                    textTransform: 'none',
                    gap: 1,
                    px: 2,
                    color: 'text.secondary',
                    bgcolor: 'background.paper',
                    '&.Mui-selected': { bgcolor: statusColors[s].bg, color: statusColors[s].fg, borderColor: `${statusColors[s].border} !important` },
                    '&.Mui-selected:hover': { bgcolor: statusColors[s].bg },
                  }}
                >
                  {statusIcon[s]}
                  {PRINT_STATUS_LABELS[s]}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </SectionCard>

          <SectionCard title="Venda">
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                  <Box sx={{ flex: 1 }}>
                    <DecimalField label="Preço de venda praticado (€)" placeholder="0,00" {...field('salePrice', 'actualSalePriceCents', 'Opcional. Pode ser definido mais tarde.')} />
                  </Box>
                  <Tooltip
                    title={
                      preview && preview.totalCostCents > 0
                        ? `Copia o preço sugerido com IVA (${formatCents(preview.suggestedSaleWithVatCents)}) para este campo`
                        : 'Disponível depois de indicar a bobina, a impressora e o peso consumido'
                    }
                  >
                    <span style={{ marginTop: 27, flexShrink: 0 }}>
                      <Button
                        variant="outlined"
                        startIcon={<AutoAwesomeOutlined />}
                        disabled={!preview || preview.totalCostCents === 0}
                        onClick={() => preview && setForm((f) => ({ ...f, salePrice: centsToInputText(preview.suggestedSaleWithVatCents) }))}
                        sx={{ whiteSpace: 'nowrap' }}
                      >
                        Usar sugestão
                      </Button>
                    </span>
                  </Tooltip>
                </Stack>
                {preview && (
                  <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>
                    Preço sugerido com IVA: <b>{formatCents(preview.suggestedSaleWithVatCents)}</b>
                  </Typography>
                )}
              </Box>
              <FormField label="Notas (opcional)" placeholder="Observações sobre o trabalho" multiline minRows={2} {...field('notes', 'notes')} />
            </Box>
            {isEdit && (
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{ mt: 2.5, p: 2, borderRadius: 2.5, border: `1px solid ${recalculate ? tokens.warningBorder : tokens.border}`, bgcolor: recalculate ? tokens.warningSoft : tokens.surfaceMuted, justifyContent: 'space-between', alignItems: { sm: 'center' } }}
              >
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {recalculate ? 'Será recalculado com os parâmetros atuais' : 'Valores históricos preservados'}
                  </Typography>
                  <Typography variant="caption">
                    {recalculate
                      ? 'Ao guardar, aplicam-se os preços, custo/hora, IVA, margem e mão de obra atuais. Os valores anteriores ficam no histórico.'
                      : 'Os custos mantêm os parâmetros originais do registo.'}
                  </Typography>
                </Box>
                {recalculate ? (
                  <Button variant="outlined" onClick={() => setRecalculate(false)} sx={{ flexShrink: 0 }}>
                    Manter valores históricos
                  </Button>
                ) : (
                  <Button variant="outlined" startIcon={<AutorenewRounded />} onClick={() => setConfirmRecalc(true)} sx={{ flexShrink: 0 }}>
                    Recalcular com parâmetros atuais
                  </Button>
                )}
              </Stack>
            )}
          </SectionCard>
        </Stack>

        <Box sx={{ position: { lg: 'sticky' }, top: { lg: tokens.topbarHeight + 24 } }}>
          <CalcSummary preview={preview} loading={previewLoading} />
          <Button type="submit" variant="contained" fullWidth size="large" disabled={mutation.isPending || exceedsStock || noSpools || noPrinters} sx={{ mt: 2, minHeight: 48, fontSize: '1rem' }}>
            {mutation.isPending ? 'A guardar…' : isEdit ? 'Guardar alterações' : 'Criar produto'}
          </Button>
          <Typography variant="caption" component="p" sx={{ textAlign: 'center', mt: 1.25 }}>
            Os valores são recalculados no servidor antes de gravar.
          </Typography>
        </Box>
      </Box>

      <ConfirmDialog
        open={confirmRecalc}
        title="Recalcular com parâmetros atuais?"
        confirmLabel="Recalcular ao guardar"
        onClose={() => setConfirmRecalc(false)}
        onConfirm={() => {
          setRecalculate(true);
          setConfirmRecalc(false);
        }}
      >
        Os custos e o preço sugerido passarão a usar os valores atuais da bobina, da impressora e da configuração de venda. Os valores anteriores ficam guardados no
        histórico de cálculo do produto. A alteração só é aplicada quando guardar.
      </ConfirmDialog>
    </>
  );
}
