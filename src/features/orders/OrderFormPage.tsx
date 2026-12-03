import AddRounded from '@mui/icons-material/AddRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import ShoppingBagOutlined from '@mui/icons-material/ShoppingBagOutlined';
import { Alert, Box, Button, Card, Checkbox, Divider, FormControlLabel, IconButton, InputAdornment, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CONTACT_SOURCE_LABELS, CONTACT_SOURCES, extrasCents, orderInputSchema, type CatalogProductDto, type ContactSource, type OrderDto, type ProductExtra } from '../../contract';
import { DateField } from '../../components/DateField';
import { contactSourceIcon } from '../../components/orderStatus';
import { ProductImage } from '../../components/ProductImage';
import { ProductSearch } from '../../components/ProductSearch';
import { useToast } from '../../components/toast';
import { ErrorState, FormField, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { useApplyOrder, useInvalidateOrders, useOrder } from '../../hooks/queries';
import { apiFieldErrors, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, eurosTextToCents, formatCents, formatOrderNumber, formatUnitCost, todayYmd } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';

interface Line {
  key: string;
  /** id da linha existente (edição) — mantém o estado «impresso». */
  id?: string;
  productId: string;
  productName: string;
  imageUrl: string | null;
  /** Preço atual do produto (null se o produto já não existir). */
  catalogPriceCents: number | null;
  /** Custo unitário com todos os extras. */
  costCents: number;
  extras: ProductExtra[];
  /** Extras (ids dos custos) que este produto não leva nesta encomenda. */
  excluded: string[];
  quantity: string;
  price: string;
  /** Valor final da linha escrito pelo utilizador (vazio = quantidade × preço). Exclui `price`. */
  total: string;
  printed: boolean;
}

let keySeq = 0;
const lineKey = () => `l${++keySeq}`;

const lineFromCatalog = (p: CatalogProductDto): Line => ({
  key: lineKey(),
  productId: p.id,
  productName: p.name,
  imageUrl: p.imageUrl,
  catalogPriceCents: p.priceCents,
  costCents: p.costCents,
  extras: p.extras,
  excluded: [],
  quantity: '',
  price: '',
  total: '',
  printed: false,
});

const linesFromOrder = (o: OrderDto): Line[] =>
  o.items.map((i) => ({
    key: lineKey(),
    id: i.id,
    productId: i.productId ?? '',
    productName: i.productName,
    imageUrl: i.productImageUrl,
    catalogPriceCents: i.catalogPriceCents,
    costCents: i.unitCostCents + extrasCents(i.extras.filter((e) => !e.included)),
    extras: i.extras,
    excluded: i.extras.filter((e) => !e.included).map((e) => e.costId),
    quantity: String(i.quantity),
    // Mantém sempre o preço registado (o preço do catálogo pode ter mudado entretanto)
    ...(i.lineTotalCents === i.unitPriceCents * i.quantity
      ? { price: centsToInputText(i.unitPriceCents), total: '' }
      : { price: '', total: centsToInputText(i.lineTotalCents) }),
    printed: i.printed,
  }));

/** Quantidade vazia = 1 (placeholder); preço vazio = preço do produto (placeholder). */
const qtyOf = (l: Line) => (l.quantity.trim() === '' ? 1 : Number(l.quantity));
/** Valor dos extras que não vão: desconta-se no custo e no preço por omissão. */
const deducted = (l: Line) => extrasCents(l.extras.filter((e) => l.excluded.includes(e.costId)));
const defaultPrice = (l: Line) => (l.catalogPriceCents === null ? null : Math.max(0, l.catalogPriceCents - deducted(l)));
const hasTotal = (l: Line) => l.total.trim() !== '';
/** Preço unitário; com valor final indicado, é calculado a partir dele (arredondado ao cêntimo). */
const priceOf = (l: Line): number => {
  if (hasTotal(l)) return Math.round((eurosTextToCents(l.total) ?? Number.NaN) / qtyOf(l));
  return l.price.trim() === '' ? (defaultPrice(l) ?? Number.NaN) : (eurosTextToCents(l.price) ?? Number.NaN);
};
const totalOf = (l: Line): number => (hasTotal(l) ? (eurosTextToCents(l.total) ?? Number.NaN) : qtyOf(l) * priceOf(l));
/** Um preço igual ao preço por omissão acompanha os extras; um preço ajustado à mão não é alterado. */
const toggleExtra = (l: Line, costId: string): Partial<Line> => ({
  excluded: l.excluded.includes(costId) ? l.excluded.filter((x) => x !== costId) : [...l.excluded, costId],
  price: !hasTotal(l) && priceOf(l) === defaultPrice(l) ? '' : l.price,
});
/** Só há colunas quando o cartão tem largura para elas (depende do menu e do resumo ao lado, não só do ecrã). */
const COLUMNS = '44px minmax(0,1fr) 124px 124px 124px 40px';

export function OrderFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const apply = useApplyOrder();
  const existing = useOrder(id);

  const [customerName, setCustomerName] = useState('');
  const [contactSource, setContactSource] = useState<ContactSource | ''>('');
  const [orderDate, setOrderDate] = useState(todayYmd());
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  /** Nº de encomendas iguais a criar (vazio = 1). */
  const [copies, setCopies] = useState('');
  const copyCount = isEdit ? 1 : Math.max(1, Number(copies) || 1);
  const [errors, setErrors] = useState<FieldErrors>({});
  const initialized = useRef(false);

  useEffect(() => {
    if (isEdit && existing.data && !initialized.current) {
      const o = existing.data;
      setCustomerName(o.customerName);
      setContactSource(o.contactSource);
      setOrderDate(o.orderDate);
      setNotes(o.notes ?? '');
      setLines(linesFromOrder(o));
      initialized.current = true;
    }
  }, [isEdit, existing.data]);

  const sold = existing.data?.status === 'sold';

  const addProduct = (p: CatalogProductDto) => {
    setLines((ls) => {
      // Produto já na encomenda (linha nova e com o mesmo preço): soma 1 à quantidade
      const same = ls.find((l) => l.productId === p.id && !l.printed && l.price.trim() === '' && !hasTotal(l) && l.excluded.length === 0);
      if (same) return ls.map((l) => (l === same ? { ...l, quantity: String(qtyOf(l) + 1) } : l));
      return [...ls, lineFromCatalog(p)];
    });
    setErrors((e) => ({ ...e, items: '' }));
  };
  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const totals = useMemo(() => {
    let total = 0;
    let cost = 0;
    let units = 0;
    let valid = true;
    for (const l of lines) {
      const q = qtyOf(l);
      const p = priceOf(l);
      if (!Number.isInteger(q) || q < 1 || Number.isNaN(p) || p < 0) {
        valid = false;
        continue;
      }
      total += totalOf(l);
      cost += q * (l.costCents - deducted(l));
      units += q;
    }
    return { total, cost, profit: total - cost, units, valid };
  }, [lines]);

  const payload = () => ({
    customerName,
    contactSource: contactSource || (undefined as unknown as ContactSource),
    orderDate,
    notes: notes || null,
    items: lines.map((l) => ({ id: l.id ?? null, productId: l.productId, quantity: qtyOf(l), unitPriceCents: priceOf(l), lineTotalCents: hasTotal(l) ? totalOf(l) : null, excludedExtras: l.excluded })),
  });

  const mutation = useMutation({
    mutationFn: async (b: ReturnType<typeof payload>) => {
      if (isEdit) return api.orders.update(id!, b);
      return copyCount > 1 ? api.orders.bulkCreate({ order: b, copies: copyCount }) : api.orders.create(b);
    },
    onSuccess: async (o) => {
      if ('created' in o) {
        toast.success(`${o.created} encomendas criadas (${o.labels[0]} a ${o.labels[o.labels.length - 1]}).`);
        await invalidate();
        navigate('/encomendas', { replace: true });
        return;
      }
      toast.success(isEdit ? 'Encomenda atualizada.' : `Encomenda ${formatOrderNumber(o.number)} criada.`);
      await apply(o); // sem estado anterior: marca também as listas como desatualizadas
      navigate(`/encomendas/${o.id}`, { replace: true });
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mutation.isPending || sold) return;
    const b = payload();
    const { errors: errs } = validate(orderInputSchema, b);
    // Erros das linhas: agregados numa mensagem
    const lineErr = Object.keys(errs).find((k) => k === 'items') ? errs.items : undefined;
    if (!totals.valid) errs.items = 'Verifique as quantidades (inteiro ≥ 1) e os preços dos produtos.';
    else if (lineErr) errs.items = lineErr;
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error('Corrija os campos assinalados.');
      return;
    }
    mutation.mutate(b);
  };

  if (isEdit && existing.isLoading) return <LoadingState />;
  if (isEdit && existing.error) return <ErrorState message={errorMessage(existing.error)} onRetry={() => existing.refetch()} />;

  return (
    <>
      <PageHeader
        title={isEdit && existing.data ? `Editar encomenda ${formatOrderNumber(existing.data.number)}` : 'Nova encomenda'}
        subtitle="Escolha os produtos do catálogo; o preço vem do produto e pode ser ajustado (desconto ou acréscimo)."
        actions={
          <Button variant="outlined" startIcon={<ArrowBackRounded />} component={Link} to={isEdit ? `/encomendas/${id}` : '/encomendas'}>
            {isEdit ? 'Voltar à encomenda' : 'Voltar'}
          </Button>
        }
      />

      {sold && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: 3 }}>
          Esta encomenda já foi vendida e não pode ser alterada. Para a editar, anule primeiro a venda em Vendas.
        </Alert>
      )}

      <Box component="form" onSubmit={submit} noValidate sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 360px' }, alignItems: 'start' }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <SectionCard title="Cliente">
            <Stack spacing={2.5}>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 220px' } }}>
                <FormField
                  label="Nome de quem encomendou"
                  placeholder="Ex.: Ana Silva"
                  autoFocus={!isEdit}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  error={!!errors.customerName}
                  helperText={errors.customerName}
                />
                <Box>
                  <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
                    Data da encomenda
                  </Typography>
                  <DateField aria-label="Data da encomenda" value={orderDate} onChange={(v) => setOrderDate(v || todayYmd())} />
                  {errors.orderDate && (
                    <Typography variant="caption" color="error" sx={{ mt: 0.75, display: 'block' }}>
                      {errors.orderDate}
                    </Typography>
                  )}
                </Box>
              </Box>
              <Box>
                <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }} id="contact-source-label">
                  Fonte de contacto
                </Typography>
                <ToggleButtonGroup
                  exclusive
                  value={contactSource}
                  onChange={(_, v: ContactSource | null) => v && setContactSource(v)}
                  aria-labelledby="contact-source-label"
                  sx={{ flexWrap: 'wrap', gap: 1, '& .MuiToggleButtonGroup-grouped': { border: `1px solid ${tokens.border} !important`, borderRadius: '10px !important', m: 0 } }}
                >
                  {CONTACT_SOURCES.map((s) => (
                    <ToggleButton
                      key={s}
                      value={s}
                      sx={{
                        textTransform: 'none',
                        gap: 1,
                        px: 2,
                        color: 'text.secondary',
                        bgcolor: 'background.paper',
                        '&.Mui-selected': { bgcolor: tokens.primarySoft, color: 'text.primary', borderColor: `${tokens.primary} !important` },
                        '&.Mui-selected:hover': { bgcolor: tokens.primarySoft },
                      }}
                    >
                      {contactSourceIcon[s]}
                      {CONTACT_SOURCE_LABELS[s]}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
                {errors.contactSource && (
                  <Typography variant="caption" color="error" sx={{ mt: 0.75, display: 'block' }}>
                    {errors.contactSource}
                  </Typography>
                )}
              </Box>
              <FormField label="Notas (opcional)" placeholder="Ex.: entregar até sexta, cor preferida…" multiline minRows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Stack>
          </SectionCard>

          <SectionCard title="Produtos" subtitle="Pesquise e adicione produtos já registados na aplicação.">
            {!sold && <ProductSearch onSelect={addProduct} error={errors.items || undefined} />}
            {lines.length === 0 ? (
              <Stack sx={{ alignItems: 'center', py: 4, color: 'text.secondary', gap: 1 }}>
                <ShoppingBagOutlined />
                <Typography variant="body2">Ainda não adicionou produtos.</Typography>
              </Stack>
            ) : (
              <Box sx={{ containerType: 'inline-size' }}>
                <Box sx={{ display: { xs: 'none', '@600': 'grid' }, gap: 1.5, mt: 2.5, gridTemplateColumns: COLUMNS }}>
                  {['', 'Produto', 'Quantidade', 'Preço unitário', 'Valor final', ''].map((h, i) => (
                    <Typography key={i} variant="caption" sx={{ fontWeight: 600 }}>
                      {h}
                    </Typography>
                  ))}
                </Box>
              <Stack divider={<Divider />} sx={{ mt: { xs: 2, '@600': 0.5 } }}>
                {lines.map((l) => {
                  const q = qtyOf(l);
                  const unit = priceOf(l);
                  const base = defaultPrice(l);
                  const diff = base !== null && !Number.isNaN(unit) && base > 0 ? (unit - base) / base : 0;
                  const lineTotal = totalOf(l);
                  const priceCustom = l.price.trim() !== '' || hasTotal(l);
                  return (
                    <Box key={l.key} sx={{ display: 'grid', gap: 1.5, py: 1.5, alignItems: 'center', gridTemplateColumns: { xs: '44px 1fr auto', '@600': COLUMNS } }}>
                      <ProductImage url={l.imageUrl} alt={l.productName} size={44} />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                          {l.productName}
                        </Typography>
                        <Typography variant="caption" component="div">
                          {l.catalogPriceCents === null ? 'Produto eliminado do catálogo' : `Preço do produto: ${formatCents(l.catalogPriceCents)}`}
                          {l.printed && (
                            <Box component="span" sx={{ ml: 1, color: 'success.main', fontWeight: 500 }}>
                              <CheckRounded sx={{ fontSize: 13, verticalAlign: '-2px' }} /> impresso
                            </Box>
                          )}
                        </Typography>
                      </Box>

                      {/* Quantidade */}
                      <Stack direction="row" sx={{ alignItems: 'center', gridColumn: { xs: '2', '@600': 'auto' } }}>
                        <IconButton size="small" aria-label="Diminuir quantidade" disabled={sold || q <= 1} onClick={() => update(l.key, { quantity: String(Math.max(1, q - 1)) })}>
                          <RemoveRounded fontSize="small" />
                        </IconButton>
                        <TextField
                          size="small"
                          value={l.quantity}
                          placeholder="1"
                          disabled={sold}
                          onChange={(e) => update(l.key, { quantity: e.target.value.replace(/[^\d]/g, '') })}
                          slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Quantidade de ${l.productName}`, style: { textAlign: 'center' } } }}
                          sx={{ width: 56 }}
                        />
                        <IconButton size="small" aria-label="Aumentar quantidade" disabled={sold} onClick={() => update(l.key, { quantity: String(q + 1) })}>
                          <AddRounded fontSize="small" />
                        </IconButton>
                      </Stack>

                      {/* Preço unitário */}
                      <Box sx={{ gridColumn: { xs: '2 / 4', '@600': 'auto' } }}>
                        <Typography variant="caption" sx={{ display: { xs: 'block', '@600': 'none' } }}>
                          Preço unitário
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          value={l.price}
                          placeholder={Number.isNaN(unit) ? '0,00' : centsToInputText(unit)}
                          disabled={sold}
                          onChange={(e) => update(l.key, { price: e.target.value, total: '' })}
                          error={Number.isNaN(unit)}
                          slotProps={{
                            htmlInput: { inputMode: 'decimal', 'aria-label': `Preço unitário de ${l.productName} (€)` },
                            input: {
                              endAdornment: priceCustom && l.catalogPriceCents !== null && !sold ? (
                                <Tooltip title="Repor o preço do produto">
                                  <IconButton size="small" edge="end" onClick={() => update(l.key, { price: '', total: '' })} aria-label="Repor o preço do produto">
                                    <ReplayRounded sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              ) : undefined,
                            },
                          }}
                        />
                        {priceCustom && diff !== 0 && Number.isFinite(diff) && (
                          <Typography variant="caption" sx={{ color: diff < 0 ? 'warning.main' : 'success.main', fontWeight: 500 }}>
                            {diff < 0 ? 'Desconto' : 'Acréscimo'} {Math.abs(Math.round(diff * 100))}%
                          </Typography>
                        )}
                      </Box>

                      {/* Valor final: escrever aqui calcula o preço unitário */}
                      <Box sx={{ gridColumn: { xs: '2 / 4', '@600': 'auto' } }}>
                        <Typography variant="caption" sx={{ display: { xs: 'block', '@600': 'none' } }}>
                          Valor final
                        </Typography>
                        <TextField
                          size="small"
                          fullWidth
                          value={l.total}
                          placeholder={Number.isNaN(lineTotal) ? '0,00' : centsToInputText(lineTotal)}
                          disabled={sold}
                          onChange={(e) => update(l.key, { total: e.target.value, price: '' })}
                          error={Number.isNaN(lineTotal)}
                          slotProps={{
                            htmlInput: { inputMode: 'decimal', 'aria-label': `Valor final de ${l.productName} (€)` },
                            input: { endAdornment: <InputAdornment position="end">€</InputAdornment> },
                          }}
                          sx={{ '& input': { fontWeight: 600 }, '& input::placeholder': { opacity: 1, color: 'text.primary' } }}
                        />
                        {hasTotal(l) && !Number.isNaN(unit) && unit * q !== lineTotal && (
                          <Typography variant="caption">unitário arredondado</Typography>
                        )}
                      </Box>
                      <Tooltip title="Remover da encomenda">
                        <Box component="span" sx={{ gridColumn: { xs: 3, '@600': 'auto' }, gridRow: { xs: 1, '@600': 'auto' } }}>
                          <IconButton aria-label={`Remover ${l.productName}`} disabled={sold} onClick={() => remove(l.key)} sx={{ color: 'text.secondary' }}>
                            <DeleteOutlineRounded fontSize="small" />
                          </IconButton>
                        </Box>
                      </Tooltip>

                      {/* Extras do produto: desmarcar os que não vão nesta encomenda */}
                      {l.extras.length > 0 && (
                        <Box role="group" aria-label={`Extras de ${l.productName}`} sx={{ gridColumn: '2 / -1', mt: -0.5 }}>
                          <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', columnGap: 1 }}>
                            <Typography variant="caption" sx={{ fontWeight: 600, mr: 0.5 }}>
                              Extras
                            </Typography>
                            {l.extras.map((e) => {
                              const included = !l.excluded.includes(e.costId);
                              return (
                                <FormControlLabel
                                  key={e.costId}
                                  disabled={sold}
                                  control={<Checkbox size="small" checked={included} onChange={() => update(l.key, toggleExtra(l, e.costId))} sx={{ p: 0.5 }} />}
                                  label={
                                    <Typography variant="body2" sx={{ fontSize: '0.8125rem', ...(!included && { textDecoration: 'line-through', color: 'text.secondary' }) }}>
                                      {e.name} ({formatUnitCost(e.quantity * e.unitCostCents)})
                                    </Typography>
                                  }
                                  sx={{ ml: 0, mr: 0.5 }}
                                />
                              );
                            })}
                          </Stack>
                          {l.excluded.length > 0 && (
                            <Typography variant="caption">
                              {unit === base
                                ? `Menos ${formatCents(deducted(l))} por unidade no custo e no preço.`
                                : `Menos ${formatCents(deducted(l))} por unidade no custo. O preço foi indicado à mão e não muda.`}
                            </Typography>
                          )}
                        </Box>
                      )}
                    </Box>
                  );
                })}
              </Stack>
              </Box>
            )}
          </SectionCard>
        </Stack>

        <Box sx={{ position: { lg: 'sticky' }, top: { lg: tokens.topbarHeight + 24 } }}>
          <Card>
            <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
              <Typography variant="h3" component="h2">
                Resumo da encomenda
              </Typography>
              <Typography variant="subtitle2" sx={{ mt: 0.25 }}>
                {totals.units === 1 ? '1 artigo' : `${totals.units} artigos`} · {lines.length === 1 ? '1 produto' : `${lines.length} produtos`}
              </Typography>
            </Box>
            <Divider />
            <Stack sx={{ px: 2.5, py: 1.5 }} spacing={1.1}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2">Total</Typography>
                <Typography className="tabular" sx={{ fontWeight: 600, fontSize: '1.15rem' }}>
                  {formatCents(totals.total)}
                </Typography>
              </Stack>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  Custo de produção
                </Typography>
                <Typography variant="body2" className="tabular">
                  {formatCents(totals.cost)}
                </Typography>
              </Stack>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  Ganho estimado
                </Typography>
                <Typography variant="body2" className="tabular" sx={{ fontWeight: 600, color: totals.profit < 0 ? 'error.main' : 'success.main' }}>
                  {formatCents(totals.profit)}
                </Typography>
              </Stack>
            </Stack>
          </Card>
          {!isEdit && (
            <Card sx={{ mt: 2, p: 2.5 }}>
              <FormField
                label="Nº de encomendas iguais"
                placeholder="1"
                value={copies}
                onChange={(e) => setCopies(e.target.value.replace(/\D/g, ''))}
                error={copyCount > 50}
                helperText={
                  copyCount > 50
                    ? 'Máximo de 50 de cada vez.'
                    : copyCount > 1
                      ? `Cria ${copyCount} encomendas separadas, cada uma com o seu número. Total: ${formatCents(totals.total * copyCount)}.`
                      : 'Para criar várias encomendas iguais de uma vez.'
                }
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              />
            </Card>
          )}
          <Button type="submit" variant="contained" fullWidth size="large" disabled={mutation.isPending || sold || copyCount > 50} sx={{ mt: 2, minHeight: 48, fontSize: '1rem' }}>
            {mutation.isPending ? 'A guardar…' : isEdit ? 'Guardar alterações' : copyCount > 1 ? `Criar ${copyCount} encomendas` : 'Criar encomenda'}
          </Button>
        </Box>
      </Box>
    </>
  );
}
