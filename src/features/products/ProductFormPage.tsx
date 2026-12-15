import AddRounded from '@mui/icons-material/AddRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import AutorenewRounded from '@mui/icons-material/AutorenewRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Alert, Box, Button, FormControlLabel, IconButton, InputAdornment, MenuItem, Stack, Switch, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import {
  calcInputs,
  computeProductCents,
  DEFAULT_FILAMENT,
  MAX_FILAMENTS,
  totalGrams,
  PRINT_STATUS_LABELS,
  PRINT_STATUSES,
  productInputSchema,
  ratesForEdit,
  ratesFromCurrent,
  ratioToPercent,
  type PrintStatus,
  type ProductDto,
  type ProductPreviewDto,
} from '../../contract';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { statusColors, statusIcon } from '../../components/status';
import { useToast } from '../../components/toast';
import { DecimalField, ErrorState, FormField, InfoBox, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { useApplyProduct, useCatalogs, useCosts, useInvalidateAll, usePrinters, useProduct, useSalesSettings } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsOr, centsToInputText, dimensionCmError, dimensionCmToMm, dimensionMmToInput, eurosTextToCents, formatCents, formatDuration, formatFactor, formatGrams, formatPerHour, parseDecimal, toInputText } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { CalcSummary } from './CalcSummary';
import { ExtrasField, extraQty, type ExtraLine } from './ExtrasField';
import { ImageField } from './ImageField';

/** Um filamento do produto (uma cor): só o peso; a bobina escolhe-se na encomenda. */
interface FilamentLine {
  key: number;
  grams: string;
}

let filamentKey = 0;
const newFilament = (grams = ''): FilamentLine => ({ key: ++filamentKey, grams });

interface Form {
  name: string;
  isB2B: boolean;
  printerId: string;
  filaments: FilamentLine[];
  hours: string;
  minutes: string;
  additional: string;
  laborMinutes: string;
  status: PrintStatus;
  salePrice: string;
  notes: string;
  imageRef: string;
  modelUrl: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  extras: ExtraLine[];
  /** Catálogo → grupo escolhido (o grupo é obrigatório em cada catálogo). */
  catalogs: Record<string, string>;
}

const emptyForm = (): Form => ({
  name: '',
  isB2B: false,
  printerId: '',
  filaments: [newFilament()],
  hours: '',
  minutes: '',
  additional: '',
  laborMinutes: '',
  status: 'pending',
  salePrice: '',
  notes: '',
  imageRef: '',
  modelUrl: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  extras: [],
  catalogs: {},
});

const fromProduct = (p: ProductDto): Form => ({
  name: p.name,
  isB2B: p.isB2B,
  printerId: p.printer.id,
  filaments: p.filaments.map((f) => newFilament(toInputText(f.grams))),
  hours: String(p.printHours),
  minutes: String(p.printMinutes),
  additional: centsToInputText(p.additionalCostCents),
  laborMinutes: String(p.laborMinutes),
  status: p.printStatus,
  salePrice: centsToInputText(p.actualSalePriceCents),
  notes: p.notes ?? '',
  imageRef: p.imageRef ?? '',
  modelUrl: p.modelUrl ?? '',
  lengthCm: dimensionMmToInput(p.dimensions?.lengthMm),
  widthCm: dimensionMmToInput(p.dimensions?.widthMm),
  heightCm: dimensionMmToInput(p.dimensions?.heightMm),
  extras: p.extras.map((e) => ({ ...e, quantity: toInputText(e.quantity) })),
  catalogs: Object.fromEntries((p.catalogs ?? []).map((c) => [c.catalogId, c.groupId])),
});

const DIMENSIONS = [
  { key: 'lengthCm', apiKey: 'lengthMm', label: 'Comprimento', placeholder: 'Ex.: 12' },
  { key: 'widthCm', apiKey: 'widthMm', label: 'Largura', placeholder: 'Ex.: 8' },
  { key: 'heightCm', apiKey: 'heightMm', label: 'Altura', placeholder: 'Ex.: 4,5' },
] as const;

const int = (s: string) => {
  const n = parseDecimal(s);
  return n === null ? 0 : Number.isInteger(n) ? n : Number.NaN;
};

function toPayload(f: Form) {
  const sale = eurosTextToCents(f.salePrice);
  return {
    name: f.name,
    isB2B: f.isB2B,
    printerId: f.printerId,
    filaments: f.filaments.map((x) => ({ grams: numOrNaN(parseDecimal(x.grams)) })),
    printHours: int(f.hours),
    printMinutes: int(f.minutes),
    additionalCostCents: centsOr(f.additional, 0),
    laborMinutes: int(f.laborMinutes),
    actualSalePriceCents: sale,
    printStatus: f.status,
    notes: f.notes || null,
    imageRef: f.imageRef.trim() || null,
    modelUrl: f.modelUrl.trim() || null,
    dimensions: { lengthMm: dimensionCmToMm(f.lengthCm), widthMm: dimensionCmToMm(f.widthCm), heightMm: dimensionCmToMm(f.heightCm) },
    extras: f.extras.map((e) => ({ costId: e.costId, quantity: extraQty(e) })),
    catalogs: Object.entries(f.catalogs).map(([catalogId, groupId]) => ({ catalogId, groupId })),
  };
}

/** Erro de cada filamento (validado aqui, para mostrar na linha certa). */
const filamentError = (g: string): string | null => {
  const n = parseDecimal(g);
  if (n === null) return 'Indique o peso em gramas.';
  if (Number.isNaN(n) || n <= 0) return 'O peso tem de ser maior que zero.';
  if (!Number.isInteger(n)) return 'Indique um número inteiro de gramas.';
  return null;
};

export function ProductFormPage({ duplicate = false }: { duplicate?: boolean }) {
  const { id } = useParams();
  const isEdit = !!id && !duplicate;
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateAll();
  const applyProduct = useApplyProduct();
  const product = useProduct(id);
  const printers = usePrinters();
  const settings = useSalesSettings();
  const costs = useCosts();
  const catalogs = useCatalogs();

  const [form, setForm] = useState<Form>(emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [recalculate, setRecalculate] = useState(false);
  const [confirmRecalc, setConfirmRecalc] = useState(false);
  const initialized = useRef(false);

  // Inicialização do formulário (edição: dados do produto; criação: primeira impressora disponível)
  useEffect(() => {
    if (initialized.current) return;
    if (isEdit) {
      if (product.data) {
        setForm(fromProduct(product.data));
        initialized.current = true;
      }
    } else if (duplicate) {
      if (product.data) {
        setForm({ ...fromProduct(product.data), name: `${product.data.name} (cópia)`, status: 'pending' });
        initialized.current = true;
      }
    } else if (printers.data) {
      const printer = printers.data.find((p) => p.isActive);
      setForm((f) => ({ ...f, printerId: printer?.id ?? '' }));
      initialized.current = true;
    }
  }, [isEdit, duplicate, product.data, printers.data]);

  const sourceProduct = product.data;
  const original = isEdit ? sourceProduct : undefined;
  const printerOptions = useMemo(() => (printers.data ?? []).filter((p) => p.isActive || p.id === sourceProduct?.printer.id), [printers.data, sourceProduct]);
  const selectedPrinter = printers.data?.find((p) => p.id === form.printerId);

  // Pré-visualização calculada aqui, com as mesmas fórmulas e regras do backend (sem pedidos à API).
  // Ao gravar, o backend volta a calcular e é esse o valor que fica.
  const preview = useMemo<ProductPreviewDto | null>(() => {
    const p = toPayload(form);
    // Filamentos ainda por preencher contam como 0 g na pré-visualização
    const grams = form.filaments.map((f) => parseDecimal(f.grams) ?? 0);
    const additional = centsOr(form.additional, 0);
    const sale = p.actualSalePriceCents;
    if (
      !selectedPrinter ||
      !settings.data ||
      grams.some((g) => Number.isNaN(g) || g < 0) ||
      [p.printHours, p.printMinutes, p.laborMinutes].some((n) => Number.isNaN(n) || n < 0) ||
      p.printMinutes > 59 ||
      p.extras.some((x) => !(x.quantity > 0)) ||
      Number.isNaN(additional) ||
      additional < 0 ||
      (sale !== null && (Number.isNaN(sale) || sale < 0))
    ) {
      return null;
    }
    const current = ratesFromCurrent(selectedPrinter, settings.data);
    const keepSnapshot = !!original && !recalculate;
    const samePrinter = original?.printer.id === selectedPrinter.id;
    const rates = keepSnapshot ? ratesForEdit(original.snapshot, current, samePrinter) : current;
    // Extras: preço guardado na linha; em recálculo, o preço atual do custo
    const extras = form.extras.map((e) => ({
      ...e,
      quantity: extraQty(e),
      unitCostCents: (recalculate ? costs.data?.find((c) => c.id === e.costId)?.unitCostCents : undefined) ?? e.unitCostCents,
    }));
    const inputs = calcInputs(
      { filaments: grams.map((g) => ({ grams: Math.round(g * 100) / 100 })), printHours: p.printHours, printMinutes: p.printMinutes, laborMinutes: p.laborMinutes, additionalCostCents: additional, actualSalePriceCents: sale },
      extras,
    );
    return {
      durationMinutes: inputs.printDurationMinutes,
      ...computeProductCents(rates, inputs),
      parameters: {
        filamentPricePerKgCents: rates.filamentPricePerKgCents,
        efficiencyFactor: Number(rates.efficiencyFactor),
        machineCostPerHour: rates.machineCostPerHour,
        vatPercent: ratioToPercent(rates.vatRate),
        marginPercent: ratioToPercent(rates.saleMarginRate),
        laborHourlyRateCents: rates.laborHourlyRateCents,
        source: !keepSnapshot ? 'current' : samePrinter ? 'snapshot' : 'mixed',
      },
    };
  }, [form, selectedPrinter, settings.data, costs.data, original, recalculate]);
  const previewLoading = settings.isLoading;
  const filamentsTotal = totalGrams(form.filaments.map((f) => ({ grams: Math.max(0, parseDecimal(f.grams) ?? 0) || 0 })));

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
    form.filaments.forEach((f, i) => {
      const msg = filamentError(f.grams);
      if (msg) errs[`filaments.${i}`] = msg;
    });
    // Medidas: o erro fica no campo certo
    const dims = productInputSchema.shape.dimensions.safeParse(b.dimensions);
    if (!dims.success) {
      for (const issue of dims.error.issues) {
        const k = `dimensions.${String(issue.path[0])}`;
        errs[k] ??= issue.message;
      }
      delete errs.dimensions;
    }
    for (const d of DIMENSIONS) {
      const error = dimensionCmError(form[d.key]);
      if (error) errs[`dimensions.${d.apiKey}`] = error;
    }
    // Em cada catálogo escolhido o grupo é obrigatório
    if (Object.entries(form.catalogs).some(([catalogId, groupId]) => !groupId && (catalogs.data ?? []).some((c) => c.id === catalogId))) {
      errs.catalogs = 'Escolha o grupo de cada catálogo.';
    }
    if (errs.filaments && form.filaments.length > 0 && form.filaments.every((f) => !filamentError(f.grams))) delete errs.filaments;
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
  if (((isEdit || duplicate) && product.isLoading) || printers.isLoading) return <LoadingState />;
  if ((isEdit || duplicate) && product.error) return <ErrorState message={errorMessage(product.error)} onRetry={() => product.refetch()} />;
  if (printers.error) return <ErrorState message={errorMessage(printers.error)} />;

  const noPrinters = !isEdit && !(printers.data ?? []).some((p) => p.isActive);

  const setFilament = (key: number, grams: string) => {
    setForm((f) => ({ ...f, filaments: f.filaments.map((x) => (x.key === key ? { ...x, grams } : x)) }));
    setErrors((e) => {
      const i = form.filaments.findIndex((x) => x.key === key);
      if (!e[`filaments.${i}`] && !e.filaments) return e;
      const { [`filaments.${i}`]: _gone, filaments: _all, ...rest } = e;
      return rest;
    });
  };
  const addFilament = () => setForm((f) => ({ ...f, filaments: [...f.filaments, newFilament()] }));
  const removeFilament = (key: number) => {
    setForm((f) => ({ ...f, filaments: f.filaments.filter((x) => x.key !== key) }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('filaments'))));
  };

  return (
    <>
      <PageHeader
        title={isEdit ? `Editar ${original?.name ?? ''}` : duplicate ? `Duplicar ${sourceProduct?.name ?? 'produto'}` : 'Novo produto'}
        subtitle={
          isEdit
            ? 'O produto é um modelo: alterá-lo não muda as encomendas já feitas nem o stock.'
            : duplicate
              ? 'Revise os dados copiados, ajuste o que for necessário e crie um novo produto.'
            : 'Indique os filamentos e o peso de cada um. O custo é estimado; as bobinas escolhem-se na encomenda.'
        }
        actions={
          <Button variant="outlined" startIcon={<ArrowBackRounded />} component={Link} to={isEdit || duplicate ? `/produtos/${id}` : '/produtos'}>
            {isEdit ? 'Voltar ao detalhe' : duplicate ? 'Voltar ao original' : 'Voltar'}
          </Button>
        }
      />

      {noPrinters && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: 3 }}>
          Para registar um produto precisa de pelo menos <Link to="/parametros/impressoras">uma impressora ativa</Link>.
        </Alert>
      )}

      <Box component="form" onSubmit={submit} noValidate sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 400px' }, alignItems: 'start' }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <SectionCard title="Identificação">
            <Stack spacing={2.5}>
              <FormField label="Nome do produto" placeholder="Ex.: Suporte de auscultadores" autoFocus={!isEdit} {...field('name', 'name')} />
              <FormControlLabel
                control={<Switch checked={form.isB2B} onChange={(e) => setForm((f) => ({ ...f, isB2B: e.target.checked }))} />}
                label="Produto B2B"
              />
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
              <Box role="group" aria-labelledby="dimensions-label">
                <Typography id="dimensions-label" component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
                  Tamanho do modelo (opcional)
                </Typography>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
                  {DIMENSIONS.map((d) => (
                    <DecimalField
                      key={d.key}
                      label={d.label}
                      placeholder={d.placeholder}
                      {...field(d.key, `dimensions.${d.apiKey}`)}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^0-9.,]/g, '').slice(0, 8);
                        setForm((f) => ({ ...f, [d.key]: v }));
                      }}
                      slotProps={{ input: { endAdornment: <InputAdornment position="end">cm</InputAdornment> } }}
                    />
                  ))}
                </Box>
                <Typography variant="caption" component="div" sx={{ mt: 0.75 }}>
                  Comprimento × largura × altura da peça impressa, em centímetros.
                </Typography>
              </Box>
            </Stack>
          </SectionCard>

          <SectionCard title="Catálogos" subtitle="Opcional. Escolha os catálogos a que o produto pertence e, em cada um, o grupo.">
            <Stack spacing={1.5}>
              <FormField
                label="Adicionar a um catálogo"
                select
                value=""
                disabled={(catalogs.data ?? []).every((c) => c.id in form.catalogs)}
                onChange={(e) => {
                  const catalogId = e.target.value;
                  if (!catalogId) return;
                  setForm((f) => ({ ...f, catalogs: { ...f.catalogs, [catalogId]: '' } }));
                }}
                helperText={(catalogs.data ?? []).length === 0 ? 'Crie catálogos na página Catálogos.' : undefined}
              >
                <MenuItem value="">— Escolher catálogo —</MenuItem>
                {(catalogs.data ?? [])
                  .filter((c) => !(c.id in form.catalogs))
                  .map((c) => (
                    <MenuItem key={c.id} value={c.id}>
                      {c.name}
                    </MenuItem>
                  ))}
              </FormField>
              {Object.entries(form.catalogs).map(([catalogId, groupId]) => {
                const catalog = (catalogs.data ?? []).find((c) => c.id === catalogId);
                if (!catalog) return null;
                return (
                  <Stack key={catalogId} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-start' } }}>
                    <FormField label="Catálogo" value={catalog.name} disabled sx={{ flex: 1 }} />
                    <FormField
                      label="Grupo"
                      select
                      required
                      value={groupId}
                      onChange={(e) => setForm((f) => ({ ...f, catalogs: { ...f.catalogs, [catalogId]: e.target.value } }))}
                      error={!!errors.catalogs && !groupId}
                      sx={{ flex: 1 }}
                    >
                      <MenuItem value="" disabled>
                        Escolha o grupo
                      </MenuItem>
                      {catalog.groups.map((g) => (
                        <MenuItem key={g.id} value={g.id}>
                          {g.name}
                        </MenuItem>
                      ))}
                    </FormField>
                    <Tooltip title="Remover do catálogo">
                      <span style={{ marginTop: 27 }}>
                        <IconButton
                          aria-label={`Remover do catálogo ${catalog.name}`}
                          onClick={() =>
                            setForm((f) => {
                              const { [catalogId]: _gone, ...rest } = f.catalogs;
                              return { ...f, catalogs: rest };
                            })
                          }
                        >
                          <DeleteOutlineRounded fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                );
              })}
              {errors.catalogs && (
                <Typography variant="caption" color="error">
                  {errors.catalogs}
                </Typography>
              )}
            </Stack>
          </SectionCard>

          <SectionCard
            title="Filamentos"
            subtitle="Um por cor, com o peso que gasta. A bobina de cada um escolhe-se na encomenda; aqui o custo é estimado com o filamento default."
          >
            <Stack spacing={1.5} role="list" aria-label="Filamentos do produto">
              {form.filaments.map((f, i) => {
                const err = errors[`filaments.${i}`];
                return (
                  <Box key={f.key} role="listitem">
                    <FormField
                      label={`Filamento ${i + 1} — peso consumido (g)`}
                      placeholder="0"
                      value={f.grams}
                      autoFocus={isEdit ? false : i > 0 && f.grams === '' && i === form.filaments.length - 1}
                      // Só gramas inteiras: letras, vírgulas e pontos são ignorados ao escrever
                      onChange={(e) => setFilament(f.key, e.target.value.replace(/\D/g, '').slice(0, 6))}
                      error={!!err}
                      helperText={err}
                      slotProps={{
                        htmlInput: { inputMode: 'numeric', pattern: '[0-9]*', autoComplete: 'off' },
                        input: {
                          endAdornment: (
                            <InputAdornment position="end" sx={{ gap: 0.5 }}>
                              <Typography variant="body2" color="text.secondary">
                                g
                              </Typography>
                              {form.filaments.length > 1 && (
                                <Tooltip title="Remover filamento">
                                  <IconButton size="small" edge="end" aria-label={`Remover filamento ${i + 1}`} onClick={() => removeFilament(f.key)} sx={{ color: 'text.secondary' }}>
                                    <DeleteOutlineRounded fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </InputAdornment>
                          ),
                        },
                      }}
                    />
                  </Box>
                );
              })}
            </Stack>
            {errors.filaments && (
              <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                {errors.filaments}
              </Typography>
            )}
            <Button variant="outlined" startIcon={<AddRounded />} onClick={addFilament} disabled={form.filaments.length >= MAX_FILAMENTS} sx={{ mt: 2 }}>
              Adicionar filamento
            </Button>
            <InfoBox>
              <b style={{ color: tokens.text }}>{DEFAULT_FILAMENT.name}</b> · {formatCents(preview?.parameters.filamentPricePerKgCents ?? DEFAULT_FILAMENT.pricePerKgCents)}/kg · fator{' '}
              {formatFactor(preview?.parameters.efficiencyFactor ?? DEFAULT_FILAMENT.efficiencyFactor)} ·{' '}
              <b style={{ color: tokens.text }}>
                {form.filaments.length === 1 ? '1 filamento' : `${form.filaments.length} filamentos`} · {formatGrams(filamentsTotal)}
              </b>
              <br />O custo real é calculado na encomenda, com o preço de cada bobina escolhida.
            </InfoBox>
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
                        : 'Disponível depois de indicar a impressora e o peso dos filamentos'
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
          <CalcSummary preview={preview} loading={previewLoading} salePriceCents={eurosTextToCents(form.salePrice)} />
          <Button type="submit" variant="contained" fullWidth size="large" disabled={mutation.isPending || noPrinters} sx={{ mt: 2, minHeight: 48, fontSize: '1rem' }}>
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
        Os custos e o preço sugerido passarão a usar os valores atuais da impressora, do filamento default e da configuração de venda. Os valores anteriores ficam guardados no
        histórico de cálculo do produto. A alteração só é aplicada quando guardar.
      </ConfirmDialog>
    </>
  );
}
