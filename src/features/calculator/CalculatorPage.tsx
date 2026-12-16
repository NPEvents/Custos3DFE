import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ColorDot } from '../../components/color';
import { useToast } from '../../components/toast';
import { DecimalField, FormField, InfoBox, PageHeader, SectionCard } from '../../components/ui';
import {
  calcInputs,
  computeProductCents,
  DEFAULT_FILAMENT,
  MAX_FILAMENTS,
  productInputSchema,
  ratesFromCurrent,
  ratioToPercent,
  totalGrams,
  type ProductPreviewDto,
} from '../../contract';
import { useApplyProduct, useCatalogs, useInvalidateAll, usePrinters, useSalesSettings } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import {
  centsOr,
  centsToInputText,
  dimensionCmError,
  dimensionCmToMm,
  eurosTextToCents,
  formatCents,
  formatDuration,
  formatFactor,
  formatGrams,
  formatNumber,
  formatPerHour,
  parseDecimal,
  toInputText,
} from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { CalcSummary } from '../products/CalcSummary';
import { ExtrasField, extraQty, type ExtraLine } from '../products/ExtrasField';
import { analyzeGcodeFile, filamentLabel, GcodeError, type GcodeAnalysis, type GcodeFilament } from './gcode';

/** Um filamento do produto em construção: peso (g) e cor (texto editável). */
interface CalcFilament {
  key: number;
  grams: string;
  colorHex: string;
  /** Rótulo original da cor (tipo / nome) para mostrar ao lado do campo. */
  label: string;
}

let filamentKey = 0;
const newFilament = (grams = '', colorHex = '', label = ''): CalcFilament => ({ key: ++filamentKey, grams, colorHex: colorHex.toUpperCase(), label });

/** Cor em texto editável → #RRGGBB (ou ''). */
function normalizeColorInput(s: string): string {
  const t = s.trim();
  if (!t) return '';
  const hex = /^#?([0-9a-fA-F]{6})$/.exec(t);
  if (!hex) return t.startsWith('#') ? t.toUpperCase() : `#${t.toUpperCase()}`;
  return `#${hex[1]!.toUpperCase()}`;
}

/** Campos do formulário de cálculo (tudo texto, como no formulário do produto). */
interface CalcForm {
  name: string;
  printerId: string;
  filaments: CalcFilament[];
  hours: string;
  minutes: string;
  additional: string;
  laborMinutes: string;
  salePrice: string;
  notes: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  extras: ExtraLine[];
}

const emptyForm = (): CalcForm => ({
  name: '',
  printerId: '',
  filaments: [newFilament()],
  hours: '',
  minutes: '',
  additional: '',
  laborMinutes: '',
  salePrice: '',
  notes: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  extras: [],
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

/** Payload para o formulário do produto (o mesmo formato que o ProductFormPage envia à API). */
function toPayload(f: CalcForm) {
  const sale = eurosTextToCents(f.salePrice);
  return {
    name: f.name,
    isB2B: false,
    printerId: f.printerId,
    filaments: f.filaments.map((x) => {
      // A API só aceita gramas > 0 com até 2 casas; um campo vazio conta como 0 só na pré-visualização
      const n = parseDecimal(x.grams);
      return { grams: n === null ? 0 : numOrNaN(n) };
    }),
    printHours: int(f.hours),
    printMinutes: int(f.minutes),
    additionalCostCents: centsOr(f.additional, 0),
    laborMinutes: int(f.laborMinutes),
    actualSalePriceCents: sale,
    printStatus: 'pending' as const,
    notes: f.notes || null,
    imageRef: null,
    modelUrl: null,
    dimensions: { lengthMm: dimensionCmToMm(f.lengthCm), widthMm: dimensionCmToMm(f.widthCm), heightMm: dimensionCmToMm(f.heightCm) },
    extras: f.extras.map((e) => ({ costId: e.costId, quantity: extraQty(e) })),
    catalogs: [],
  };
}

/** Arredonda para 2 casas (o que a API aceita em gramas). */
const round2 = (n: number) => Math.round(n * 100) / 100;

export function CalculatorPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateAll();
  const applyProduct = useApplyProduct();
  const printers = usePrinters();
  const settings = useSalesSettings();
  const catalogs = useCatalogs();

  const [form, setForm] = useState<CalcForm>(emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [analysis, setAnalysis] = useState<GcodeAnalysis | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Impressora por omissão: a primeira ativa
  const defaultPrinterId = useMemo(() => (printers.data ?? []).find((p) => p.isActive)?.id ?? '', [printers.data]);
  const printerId = form.printerId || defaultPrinterId;
  const selectedPrinter = useMemo(() => (printers.data ?? []).find((p) => p.id === printerId), [printers.data, printerId]);

  // Pré-visualização: as MESMAS fórmulas e regras do ProductFormPage (sem pedidos à API).
  const preview = useMemo<ProductPreviewDto | null>(() => {
    const p = toPayload(form);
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
    const rates = ratesFromCurrent(selectedPrinter, settings.data);
    const inputs = calcInputs(
      {
        filaments: grams.map((g) => ({ grams: round2(g) })),
        printHours: p.printHours,
        printMinutes: p.printMinutes,
        laborMinutes: p.laborMinutes,
        additionalCostCents: additional,
        actualSalePriceCents: sale,
      },
      form.extras.map((e) => ({ ...e, quantity: extraQty(e) })),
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
        source: 'current',
      },
    };
  }, [form, selectedPrinter, settings.data]);

  const analysisMatchesForm =
    analysis !== null &&
    analysis.grams !== null &&
    form.filaments.length === analysis.filaments.length &&
    form.filaments.every((f, i) => parseDecimal(f.grams) === analysis.filaments[i]?.grams);
  const filamentsTotal = analysisMatchesForm
    ? analysis.grams!
    : totalGrams(form.filaments.map((f) => ({ grams: Math.max(0, parseDecimal(f.grams) ?? 0) || 0 })));

  const setField = <K extends keyof CalcForm>(key: K, value: CalcForm[K]) => setForm((f) => ({ ...f, [key]: value }));

  // ---- leitura do G-code ----
  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    setReadingFile(true);
    try {
      const a = await analyzeGcodeFile(file);
      setAnalysis(a);

      // Preenche o formulário com o que o ficheiro trouxe, mantendo o que já estava preenchido
      setForm((f) => {
        const filaments: CalcFilament[] = a.filaments.slice(0, MAX_FILAMENTS).map((fil: GcodeFilament) =>
          newFilament(fil.grams !== null ? toInputText(round2(fil.grams)) : '', fil.colorHex ?? '', fil.label ?? ''),
        );
        const dims = a.dimensions;
        const totalMinutes = a.durationMinutes;
        const hours = totalMinutes !== null ? String(Math.floor(totalMinutes / 60)) : '';
        const minutes = totalMinutes !== null ? String(totalMinutes % 60) : '';
        return {
          ...f,
          name: f.name || a.fileName.replace(/\.(gcode|gco|txt|gcode\.txt)$/i, ''),
          filaments: filaments.length > 0 ? filaments : [newFilament()],
          hours: hours !== '' ? hours : f.hours,
          minutes: minutes !== '' ? minutes : f.minutes,
          lengthCm: dims ? toInputText(Number((dims.lengthMm / 10).toFixed(2))) : f.lengthCm,
          widthCm: dims ? toInputText(Number((dims.widthMm / 10).toFixed(2))) : f.widthCm,
          heightCm: dims ? toInputText(Number((dims.heightMm / 10).toFixed(2))) : f.heightCm,
        };
      });
      setErrors({});
      toast.success(`G-code lido: ${a.filaments.length === 1 ? '1 filamento' : `${a.filaments.length} filamentos`}${a.grams !== null ? `, ${formatGrams(a.grams)}` : ''}${a.durationMinutes !== null ? `, ${formatDuration(a.durationMinutes)}` : ''}.`);
    } catch (e) {
      setAnalysis(null);
      const msg = e instanceof GcodeError ? e.message : 'Não foi possível ler o ficheiro.';
      setFileError(msg);
      toast.error(msg);
    } finally {
      setReadingFile(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  // ---- filamentos ----
  const setFilament = (key: number, patch: Partial<CalcFilament>) => {
    setForm((f) => ({ ...f, filaments: f.filaments.map((x) => (x.key === key ? { ...x, ...patch } : x)) }));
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

  const field = (key: keyof CalcForm, apiKey: string, help?: string) => ({
    name: key,
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setField(key, e.target.value as never),
    error: !!errors[apiKey],
    helperText: errors[apiKey] ?? help,
  });

  const filamentError = (g: string): string | null => {
    const n = parseDecimal(g);
    if (n === null) return 'Indique o peso em gramas.';
    if (Number.isNaN(n) || n <= 0) return 'O peso tem de ser maior que zero.';
    if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 'No máximo 2 casas decimais.';
    return null;
  };

  const noPrinters = !(printers.data ?? []).some((p) => p.isActive);

  // ---- criar produto ----
  const createProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const b = { ...toPayload(form), printerId };
    const { errors: errs } = validate(productInputSchema, b);
    form.filaments.forEach((f, i) => {
      const msg = filamentError(f.grams);
      if (msg) errs[`filaments.${i}`] = msg;
    });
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
    if (errs.filaments && form.filaments.length > 0 && form.filaments.every((f) => !filamentError(f.grams))) delete errs.filaments;
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error(errs.filaments ?? errs.name ?? 'Corrija os campos assinalados.');
      return;
    }
    setSaving(true);
    try {
      const created = await api.products.create(b);
      toast.success('Produto criado a partir da calculadora.');
      await invalidate('none');
      applyProduct(created);
      navigate(`/produtos/${created.id}`);
    } catch (err) {
      setErrors(apiFieldErrors(err));
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Etiqueta de origem dos valores lidos do ficheiro
  const sourceLabel: Record<'slicer' | 'extrusion' | 'm73' | 'commands' | 'none', string> = {
    slicer: 'slicer',
    extrusion: 'calculado pelo E do G-code',
    m73: 'progresso M73',
    commands: 'comandos de troca',
    none: '—',
  };

  return (
    <>
      <PageHeader
        title="Calculadora"
        subtitle="Partilhe um ficheiro G-code para identificar as cores, o filamento gasto, a duração e o tamanho da peça. O preço é calculado com as mesmas fórmulas do produto."
        actions={
          <MuiButton
            variant="outlined"
            startIcon={<RestartAltRounded />}
            onClick={() => {
              setForm(emptyForm());
              setAnalysis(null);
              setFileError(null);
              setErrors({});
            }}
            disabled={saving}
          >
            Limpar
          </MuiButton>
        }
      />

      {noPrinters && (
        <Box sx={{ mb: 2.5, p: 2, borderRadius: 2.5, bgcolor: tokens.warningSoft, border: `1px solid ${tokens.warningBorder}` }}>
          <Typography variant="body2" sx={{ color: tokens.warning }}>
            Para calcular e criar um produto precisa de pelo menos uma <a href="/parametros/impressoras">impressora ativa</a>.
          </Typography>
        </Box>
      )}

      <Box component="form" onSubmit={createProduct} noValidate sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 400px' }, alignItems: 'start' }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <SectionCard title="Ficheiro G-code" subtitle="O ficheiro é lido aqui no navegador (não sai deste computador).">
            <input
              ref={fileInput}
              type="file"
              accept=".gcode,.gco,.gcode.txt,.txt"
              hidden
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              sx={{ alignItems: { sm: 'center' }, p: 2.5, borderRadius: 2.5, border: `1px dashed ${fileError ? tokens.error : tokens.border}`, bgcolor: tokens.surfaceMuted }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {analysis ? analysis.fileName : 'Nenhum ficheiro selecionado'}
                </Typography>
                <Typography variant="caption" component="div" sx={{ mt: 0.25 }}>
                  {analysis
                    ? `${analysis.slicer} · cores ${sourceLabel[analysis.sources.colors]} · filamento ${sourceLabel[analysis.sources.grams]} · tempo ${sourceLabel[analysis.sources.duration]}`
                    : 'Arraste ou escolha um .gcode exportado pelo slicer (PrusaSlicer, Bambu Studio, OrcaSlicer, Cura…).'}
                </Typography>
              </Box>
              <MuiButton variant="contained" startIcon={<FileUploadOutlined />} onClick={() => fileInput.current?.click()} disabled={readingFile}>
                {readingFile ? 'A ler…' : analysis ? 'Trocar ficheiro' : 'Escolher G-code'}
              </MuiButton>
            </Stack>
            {fileError && (
              <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                {fileError}
              </Typography>
            )}
            {analysis && (
              <Box sx={{ mt: 2 }}>
                <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                  {analysis.filaments.map((fil) => (
                    <Stack
                      key={fil.index}
                      direction="row"
                      spacing={0.75}
                      sx={{ alignItems: 'center', px: 1.25, py: 0.5, borderRadius: 999, border: `1px solid ${tokens.border}`, bgcolor: 'background.paper' }}
                    >
                      <ColorDot hex={fil.colorHex} size={14} title={fil.colorHex ?? undefined} />
                      <Typography variant="caption" sx={{ color: tokens.text, fontWeight: 500 }}>
                        {filamentLabel(fil)}
                        {fil.grams !== null ? ` · ${formatGrams(fil.grams)}` : ''}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
                {analysis.warnings.length > 0 && (
                  <InfoBox>
                    {analysis.warnings.map((w) => (
                      <span key={w} style={{ display: 'block' }}>
                        {w}
                      </span>
                    ))}
                  </InfoBox>
                )}
              </Box>
            )}
          </SectionCard>

          <SectionCard title="Identificação">
            <Stack spacing={2.5}>
              <FormField label="Nome do produto" placeholder="Ex.: Suporte de auscultadores" autoFocus {...field('name', 'name')} />
              <Box role="group" aria-labelledby="dimensions-label">
                <Typography id="dimensions-label" component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
                  Tamanho da peça (opcional)
                </Typography>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
                  {DIMENSIONS.map((d) => (
                    <DecimalField
                      key={d.key}
                      label={d.label}
                      placeholder={d.placeholder}
                      {...field(d.key, `dimensions.${d.apiKey}`)}
                      onChange={(e) => setField(d.key, e.target.value.replace(/[^0-9.,]/g, '').slice(0, 8))}
                      slotProps={{ input: { endAdornment: <span style={{ fontSize: 13, color: tokens.textMuted }}>cm</span> } }}
                    />
                  ))}
                </Box>
                <Typography variant="caption" component="div" sx={{ mt: 0.75 }}>
                  Comprimento × largura × altura em centímetros. Preenchido pelo G-code quando o ficheiro o traz.
                </Typography>
              </Box>
            </Stack>
          </SectionCard>

          <SectionCard
            title="Filamentos"
            subtitle="Um por cor, com o peso gasto. A cor vem do G-code e pode ser ajustada; o custo do material é estimado com o filamento default."
          >
            <Stack spacing={1.5} role="list" aria-label="Filamentos do produto">
              {form.filaments.map((f, i) => {
                const err = errors[`filaments.${i}`];
                return (
                  <Box key={f.key} role="listitem" sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1.6fr) minmax(0, 1fr)' }, alignItems: 'start' }}>
                    <FormField
                      label={`Filamento ${i + 1} — peso consumido (g)`}
                      placeholder="0"
                      value={f.grams}
                      autoFocus={i > 0 && f.grams === '' && i === form.filaments.length - 1}
                      onChange={(e) => setFilament(f.key, { grams: e.target.value.replace(/[^0-9.,]/g, '').slice(0, 8) })}
                      error={!!err}
                      helperText={err ?? (f.label ? `${f.label}` : undefined)}
                      slotProps={{
                        htmlInput: { inputMode: 'decimal', autoComplete: 'off' },
                        input: {
                          endAdornment: (
                            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', pr: 0.5 }}>
                              <Typography variant="body2" color="text.secondary">
                                g
                              </Typography>
                              {form.filaments.length > 1 && (
                                <MuiButton
                                  size="small"
                                  aria-label={`Remover filamento ${i + 1}`}
                                  onClick={() => removeFilament(f.key)}
                                  sx={{ minWidth: 0, px: 0.75, color: 'text.secondary' }}
                                >
                                  <DeleteOutlineRounded fontSize="small" />
                                </MuiButton>
                              )}
                            </Stack>
                          ),
                        },
                      }}
                    />
                    <Box>
                      <Typography component="label" htmlFor={`cor-filamento-${f.key}`} variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 500, mb: 0.75 }}>
                        <ColorDot hex={normalizeColorInput(f.colorHex) || null} size={14} />
                        Cor (HEX)
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Box
                          component="input"
                          type="color"
                          aria-label={`Selecionar cor do filamento ${i + 1}`}
                          value={/^#[0-9a-fA-F]{6}$/.test(f.colorHex) ? f.colorHex : '#ffffff'}
                          onChange={(e) => setFilament(f.key, { colorHex: (e.target as HTMLInputElement).value.toUpperCase() })}
                          style={{ width: 40, height: 40, padding: 0, border: `1px solid ${tokens.border}`, borderRadius: 8, background: 'none', cursor: 'pointer', flexShrink: 0 }}
                        />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <FormField
                            id={`cor-filamento-${f.key}`}
                            label="Cor do filamento (HEX)"
                            placeholder="#RRGGBB"
                            value={f.colorHex}
                            onChange={(e) => setFilament(f.key, { colorHex: e.target.value.toUpperCase() })}
                            onBlur={(e) => setFilament(f.key, { colorHex: normalizeColorInput(e.target.value) })}
                            slotProps={{ htmlInput: { autoComplete: 'off', maxLength: 7 } }}
                          />
                        </Box>
                      </Stack>
                    </Box>
                  </Box>
                );
              })}
            </Stack>
            {errors.filaments && (
              <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                {errors.filaments}
              </Typography>
            )}
            <MuiButton variant="outlined" startIcon={<span style={{ fontSize: 20, lineHeight: 1 }}>+</span>} onClick={addFilament} disabled={form.filaments.length >= MAX_FILAMENTS} sx={{ mt: 2 }}>
              Adicionar filamento
            </MuiButton>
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
              <FormField label="Impressora" select value={printerId} onChange={(e) => setField('printerId', e.target.value)} error={!!errors.printerId} helperText={errors.printerId} slotProps={{ select: { displayEmpty: true } }}>
                <MenuItem value="" disabled>
                  Selecione uma impressora
                </MenuItem>
                {(printers.data ?? [])
                  .filter((p) => p.isActive || p.id === printerId)
                  .map((p) => (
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
            <ExtrasField value={form.extras} onChange={(extras) => setField('extras', extras)} useCurrentPrices error={errors.extras} />
          </SectionCard>

          <SectionCard title="Venda">
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                  <Box sx={{ flex: 1 }}>
                    <DecimalField label="Preço de venda praticado (€)" placeholder="0,00" {...field('salePrice', 'actualSalePriceCents', 'Opcional. Pode ser definido mais tarde.')} />
                  </Box>
                  <span style={{ marginTop: 27, flexShrink: 0 }}>
                    <MuiButton
                      variant="outlined"
                      disabled={!preview || preview.totalCostCents === 0}
                      onClick={() => preview && setField('salePrice', centsToInputText(preview.suggestedSaleWithVatCents))}
                      sx={{ whiteSpace: 'nowrap' }}
                    >
                      Usar sugestão
                    </MuiButton>
                  </span>
                </Stack>
                {preview && (
                  <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>
                    Preço sugerido com IVA: <b>{formatCents(preview.suggestedSaleWithVatCents)}</b>
                  </Typography>
                )}
              </Box>
              <FormField label="Notas (opcional)" placeholder="Observações sobre o trabalho" multiline minRows={2} {...field('notes', 'notes')} />
            </Box>
          </SectionCard>
        </Stack>

        <Box sx={{ position: { lg: 'sticky' }, top: { lg: tokens.topbarHeight + 24 } }}>
          <CalcSummary preview={preview} loading={settings.isLoading} salePriceCents={eurosTextToCents(form.salePrice)} />
          <MuiButton
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            startIcon={<CalculateOutlined />}
            disabled={saving || noPrinters}
            sx={{ mt: 2, minHeight: 48, fontSize: '1rem' }}
          >
            {saving ? 'A criar produto…' : 'Criar produto com estas confs'}
          </MuiButton>
          <Typography variant="caption" component="p" sx={{ textAlign: 'center', mt: 1.25 }}>
            Cria o produto com os pesos, duração, tamanho e preço desta calculadora (sem catálogos).
          </Typography>
          {preview && (
            <Typography variant="caption" component="p" sx={{ textAlign: 'center', mt: 0.5 }}>
              {formatNumber(preview.totalCostCents / 100, 2, 2)} € de custo · {formatNumber(preview.suggestedSaleWithVatCents / 100, 2, 2)} € com IVA
            </Typography>
          )}
        </Box>
      </Box>

      {catalogs.data && catalogs.data.length > 0 && (
        <Typography variant="caption" component="p" sx={{ mt: 2 }}>
          Os catálogos associam-se depois na página de edição do produto.
        </Typography>
      )}
    </>
  );
}
