import AddRounded from '@mui/icons-material/AddRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import ShoppingBagOutlined from '@mui/icons-material/ShoppingBagOutlined';
import { Alert, Box, Button, Card, Checkbox, Divider, FormControlLabel, IconButton, InputAdornment, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  allocateGrams,
  orderCostsCents,
  CONTACT_SOURCE_LABELS,
  CONTACT_SOURCES,
  extrasCents,
  neededGrams,
  orderInputSchema,
  realUnitCostCents,
  type CatalogProductDto,
  type ContactSource,
  type OrderDto,
  type OrderKind,
  type ProductExtra,
  type StockColor,
  type StockItemDto,
} from '../../contract';
import { DateField } from '../../components/DateField';
import { contactSourceIcon } from '../../components/orderStatus';
import { ProductImage } from '../../components/ProductImage';
import { ProductSearch } from '../../components/ProductSearch';
import { useToast } from '../../components/toast';
import { ErrorState, FormField, LoadingState, PageHeader, SectionCard } from '../../components/ui';
import { keys, useApplyOrder, useFilaments, useInvalidateOrders, useOrder, useStockItems } from '../../hooks/queries';
import { apiFieldErrors, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, eurosTextToCents, formatCents, formatGrams, formatOrderNumber, formatUnitCost, todayYmd } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { StockColors } from '../stock/StockColors';
import { StockSearch } from '../stock/StockSearch';
import { LineFilaments, type Slot, type SlotAlloc } from './LineFilaments';
import { OrderCostsField, orderCostQty, orderCostUnitCents, quantityText, type OrderCostLine } from './OrderCostsField';

interface Line {
  key: string;
  /** id da linha existente (edição) — mantém o estado «impresso». */
  id?: string;
  productId: string;
  productName: string;
  imageUrl: string | null;
  /** Preço atual do produto (null se o produto já não existir). */
  catalogPriceCents: number | null;
  /** Custo unitário com todos os extras (estimado, até as bobinas estarem todas escolhidas). */
  costCents: number;
  /** Custo unitário sem o material (com todos os extras); null nas linhas antigas. */
  baseCostCents: number | null;
  /** Filamentos e bobinas escolhidas. null = linha antiga (sem bobinas, fica como está). */
  slots: Slot[] | null;
  extras: ProductExtra[];
  /** Extras (ids dos custos) que este produto não leva nesta encomenda. */
  excluded: string[];
  quantity: string;
  price: string;
  /** Valor final da linha escrito pelo utilizador (vazio = quantidade × preço). Exclui `price`. */
  total: string;
  /** Notas/observações deste produto (independentes das notas da encomenda). */
  notes: string;
  printed: boolean;
  /** Linha que sai do stock (encomendas): já impressa, sem bobinas, custo do stock. */
  stock?: { itemId: string; colors: StockColor[]; ownQty: number };
  /** Stocks: produto já impresso, já em «Produtos em stock» — não se altera aqui. */
  locked: boolean;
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
  baseCostCents: p.costCents - p.materialCostCents,
  slots: p.filaments.map((f) => ({ grams: f.grams, spoolIds: [''], prev: [] })),
  extras: p.extras,
  excluded: [],
  quantity: '',
  price: '',
  total: '',
  notes: '',
  printed: false,
  locked: false,
});

const lineFromStock = (s: StockItemDto): Line => ({
  key: lineKey(),
  productId: s.productId,
  productName: s.productName,
  imageUrl: s.imageUrl,
  catalogPriceCents: s.priceCents,
  costCents: s.unitCostCents,
  baseCostCents: null,
  slots: null,
  extras: [],
  excluded: [],
  quantity: '',
  price: '',
  total: '',
  notes: '',
  printed: true,
  stock: { itemId: s.id, colors: s.colors, ownQty: 0 },
  locked: false,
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
    baseCostCents: i.baseUnitCostCents,
    slots: i.filaments?.map((f) => ({ grams: f.grams, spoolIds: f.spools.map((s) => s.spoolId), prev: f.spools })) ?? null,
    extras: i.extras,
    excluded: i.extras.filter((e) => !e.included).map((e) => e.costId),
    quantity: String(i.quantity),
    // Mantém sempre o preço registado (o preço do catálogo pode ter mudado entretanto)
    ...(i.lineTotalCents === i.unitPriceCents * i.quantity
      ? { price: centsToInputText(i.unitPriceCents), total: '' }
      : { price: '', total: centsToInputText(i.lineTotalCents) }),
    notes: i.notes ?? '',
    printed: i.printed,
    stock: i.stockItemId ? { itemId: i.stockItemId, colors: i.stockColors ?? [], ownQty: i.quantity } : undefined,
    locked: (o.kind === 'stock' || o.inventoryFlow) && i.printed,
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
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Só há colunas quando o cartão tem largura para elas (depende do menu e do resumo ao lado, não só do ecrã). */
const COLUMNS = '44px minmax(0,1fr) 124px 124px 124px 40px';
/** Stock: sem preços. */
const STOCK_COLUMNS = '44px minmax(0,1fr) 124px 40px';

/** Formulário de encomenda ou de stock (kind="stock": sem cliente, preços nem fonte de contacto). */
export function OrderFormPage({ kind = 'order' }: { kind?: OrderKind }) {
  const { id } = useParams();
  const isEdit = !!id;
  const isStock = kind === 'stock';
  const basePath = isStock ? '/stock' : '/encomendas';
  const noun = isStock ? 'stock' : 'encomenda';
  const navigate = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const qc = useQueryClient();
  const apply = useApplyOrder();
  const existing = useOrder(id);
  const filaments = useFilaments();

  const [customerName, setCustomerName] = useState('');
  const [contactSource, setContactSource] = useState<ContactSource | ''>('');
  const [orderDate, setOrderDate] = useState(todayYmd());
  const [notes, setNotes] = useState('');
  /** Custos adicionais da encomenda (escolhidos em Custos, quantidades próprias). */
  const [costLines, setCostLines] = useState<OrderCostLine[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  /** Nº de encomendas iguais a criar (vazio = 1). */
  const [copies, setCopies] = useState('');
  const copyCount = isEdit || isStock ? 1 : Math.max(1, Number(copies) || 1);
  /** Produtos novos (a imprimir) ou do stock (já impressos). */
  const [source, setSource] = useState<'new' | 'stock'>('new');
  const [errors, setErrors] = useState<FieldErrors>({});
  /** Depois de tentar gravar: assinala as bobinas por escolher. */
  const [submitted, setSubmitted] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    if (isEdit && existing.data && !initialized.current) {
      const o = existing.data;
      setCustomerName(o.customerName);
      setContactSource(o.contactSource ?? '');
      setOrderDate(o.orderDate);
      setNotes(o.notes ?? '');
      setCostLines((o.costs ?? []).map((c) => ({ ...c, quantity: quantityText(c.quantity) })));
      setLines(linesFromOrder(o));
      initialized.current = true;
    }
  }, [isEdit, existing.data]);

  const sold = existing.data?.status === 'sold';

  const addProduct = (p: CatalogProductDto) => {
    setLines((ls) => {
      if (!isStock) return [...ls, lineFromCatalog(p)];
      // Produto já na encomenda (linha nova e com o mesmo preço): soma 1 à quantidade
      const same = ls.find((l) => l.productId === p.id && !l.printed && l.price.trim() === '' && !hasTotal(l) && l.excluded.length === 0);
      if (same) return ls.map((l) => (l === same ? { ...l, quantity: String(qtyOf(l) + 1) } : l));
      return [...ls, lineFromCatalog(p)];
    });
    setErrors((e) => ({ ...e, items: '' }));
  };
  /** Do stock: a mesma linha de stock soma 1 à quantidade. */
  const addFromStock = (st: StockItemDto) => {
    setLines((ls) => {
      const same = ls.find((l) => l.stock?.itemId === st.id);
      if (same) return ls.map((l) => (l === same ? { ...l, quantity: String(qtyOf(l) + 1) } : l));
      return [...ls, lineFromStock(st)];
    });
    setErrors((e) => ({ ...e, items: '' }));
  };
  const update = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  // ---- Produtos do stock: o máximo de cada linha (o que há + o que esta encomenda já tinha) ----
  const stockAvail = useStockItems({ limit: 200 }, !isStock);
  const stockMax = useMemo(() => {
    const avail = new Map((stockAvail.data ?? []).map((s) => [s.id, s.quantity]));
    return (l: Line) => (l.stock ? (avail.get(l.stock.itemId) ?? 0) + l.stock.ownQty : Infinity);
  }, [stockAvail.data]);
  /** Unidades de cada linha de stock já nesta encomenda (para a pesquisa só oferecer o resto). */
  const reservedOf = (itemId: string) => lines.filter((l) => l.stock?.itemId === itemId).reduce((n, l) => n + qtyOf(l) - (l.stock?.ownQty ?? 0), 0);
  const stockShort = lines.filter((l) => l.stock && stockAvail.data && qtyOf(l) > stockMax(l));

  // ---- Bobinas: stock disponível e distribuição das gramas ----
  const spoolsById = useMemo(() => new Map((filaments.data ?? []).map((s) => [s.id, s])), [filaments.data]);
  /** O que esta encomenda já gastou (edição): volta a estar disponível para ela. */
  const ownUsage = useMemo(() => {
    const m = new Map<string, number>();
    if (existing.data && !existing.data.inventoryFlow && existing.data.status !== 'sold') {
      for (const it of existing.data.items) for (const f of it.filaments ?? []) for (const s of f.spools) m.set(s.spoolId, round2((m.get(s.spoolId) ?? 0) + s.grams));
    }
    return m;
  }, [existing.data]);
  const availableOf = useMemo(
    () => (spoolId: string) => {
      const s = spoolsById.get(spoolId);
      if (!s) return 0;
      // Bobina concluída: pode ser usada, mas não desconta filamento (dá sempre o que é preciso)
      if (!s.isActive) return Number.POSITIVE_INFINITY;
      return round2(s.currentStockGrams + (ownUsage.get(spoolId) ?? 0));
    },
    [spoolsById, ownUsage],
  );
  const spoolOptions = useMemo(() => filaments.data ?? [], [filaments.data]);

  /** Distribui as gramas de cada filamento pelas bobinas, linha a linha (uma bobina pode servir várias). */
  const allocation = useMemo(() => {
    const left = new Map<string, number>();
    const avail = (id: string) => (left.has(id) ? left.get(id)! : availableOf(id));
    const usage = new Map<string, number>();
    const perLine = lines.map((l): SlotAlloc[] | null => {
      if (!l.slots) return null;
      const q = qtyOf(l);
      const qty = Number.isInteger(q) && q >= 1 ? q : 1;
      return l.slots.map((slot) => {
        const need = neededGrams(slot.grams, qty);
        if (l.locked) {
          return { need, byId: new Map(slot.prev.map((spool) => [spool.spoolId, spool.grams])), missing: 0, incomplete: false, lastAvailable: 0 };
        }
        const ids = slot.spoolIds.filter(Boolean);
        const lastAvailable = ids.length ? Math.max(0, avail(ids[ids.length - 1]!)) : 0;
        const r = allocateGrams(need, ids, avail);
        const byId = new Map<string, number>();
        ids.forEach((id, k) => {
          const g = r.grams[k] ?? 0;
          byId.set(id, g);
          left.set(id, round2(avail(id) - g));
          usage.set(id, round2((usage.get(id) ?? 0) + g));
        });
        return { need, byId, missing: ids.length ? r.missing : 0, incomplete: ids.length === 0 || slot.spoolIds.some((x) => !x), lastAvailable };
      });
    });
    return { perLine, usage };
  }, [lines, availableOf]);

  /** Custo unitário: real quando as bobinas estão todas escolhidas e chegam; senão a estimativa do produto. */
  const unitCostOf = (l: Line, allocs: SlotAlloc[] | null): { cents: number; estimated: boolean } => {
    if (l.stock) return { cents: l.costCents, estimated: false };
    const fallback = { cents: l.costCents - deducted(l), estimated: !!l.slots };
    if (!l.slots || !allocs || l.baseCostCents === null || allocs.some((a) => a.incomplete)) return fallback;
    const q = qtyOf(l);
    if (!Number.isInteger(q) || q < 1) return fallback;
    const filamentsUsed = l.slots.map((slot, i) => ({
      grams: slot.grams,
      spools: [...allocs[i]!.byId].map(([spoolId, grams]) => {
        const prev = slot.prev.find((p) => p.spoolId === spoolId);
        const s = spoolsById.get(spoolId);
        return { spoolId, name: '', colorHex: null, grams, pricePerKgCents: prev?.pricePerKgCents ?? s?.pricePerKgCents ?? 0, efficiencyFactor: prev?.efficiencyFactor ?? s?.efficiencyFactor ?? 1 };
      }),
    }));
    return { cents: realUnitCostCents(l.baseCostCents, deducted(l), filamentsUsed, q), estimated: false };
  };

  const totals = useMemo(() => {
    let total = 0;
    let cost = 0;
    let units = 0;
    let valid = true;
    let estimated = false;
    lines.forEach((l, idx) => {
      const q = qtyOf(l);
      const p = isStock ? 0 : priceOf(l);
      if (!Number.isInteger(q) || q < 1 || Number.isNaN(p) || p < 0) {
        valid = false;
        return;
      }
      const c = unitCostOf(l, allocation.perLine[idx] ?? null);
      estimated ||= c.estimated;
      total += isStock ? 0 : totalOf(l);
      cost += q * c.cents;
      units += q;
    });
    // Custos adicionais: só contam se as quantidades e os preços forem válidos (e não no stock)
    const extraCosts = isStock ? 0 : orderCostsCents(costLines.map((c) => ({ ...c, quantity: orderCostQty(c), unitCostCents: orderCostUnitCents(c) })));
    const extraValid = isStock || costLines.every((c) => orderCostQty(c) > 0 && Number.isFinite(orderCostUnitCents(c)) && orderCostUnitCents(c) >= 0);
    cost += extraCosts;
    return { total, cost, profit: total - cost, extraCosts, units, valid: valid && extraValid, estimated };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, allocation, spoolsById, costLines, isStock]);

  /** Bobinas por escolher. (Se uma bobina não chega, grava na mesma: a bobina fica a 0 g.) */
  const spoolProblems = allocation.perLine.some((a) => a?.some((s) => s.incomplete));
  /** Várias encomendas iguais: cada bobina tem de chegar para todas. */
  const copiesShortage = useMemo(() => {
    if (copyCount <= 1) return null;
    for (const [id, g] of allocation.usage) {
      const need = round2(g * copyCount);
      if (need > availableOf(id)) return { name: spoolsById.get(id)?.name ?? '', need, available: availableOf(id) };
    }
    return null;
  }, [allocation, copyCount, availableOf, spoolsById]);

  const payload = () => ({
    kind,
    customerName: isStock ? '' : customerName,
    contactSource: isStock ? null : contactSource || (undefined as unknown as ContactSource),
    orderDate,
    notes: notes || null,
    costs: isStock ? [] : costLines.map((c) => ({ costId: c.costId, quantity: orderCostQty(c), unitCostCents: orderCostUnitCents(c) })),
    items: lines.map((l, idx) => ({
      id: l.id ?? null,
      productId: l.productId,
      stockItemId: l.stock?.itemId ?? null,
      quantity: qtyOf(l),
      unitPriceCents: isStock ? 0 : priceOf(l),
      lineTotalCents: !isStock && hasTotal(l) ? totalOf(l) : null,
      excludedExtras: l.excluded,
      notes: l.notes.trim() || null,
      filaments: l.slots
        ? l.slots.map((slot, i) => ({
            spools: slot.spoolIds
              .filter(Boolean)
              .map((spoolId) => ({ spoolId, grams: allocation.perLine[idx]?.[i]?.byId.get(spoolId) ?? 0 }))
              .filter((s) => s.grams > 0),
          }))
        : null,
    })),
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
        navigate(basePath, { replace: true });
        return;
      }
      toast.success(isEdit ? (isStock ? 'Stock atualizado.' : 'Encomenda atualizada.') : isStock ? `Stock ${formatOrderNumber(o.number)} criado.` : `Encomenda ${formatOrderNumber(o.number)} criada.`);
      await apply(o); // sem estado anterior: marca também as listas como desatualizadas
      // O uso dos extras e o stock das bobinas mudaram
      await Promise.all([keys.costs, keys.dashboard].map((queryKey) => qc.invalidateQueries({ queryKey, refetchType: 'none' })));
      await qc.invalidateQueries({ queryKey: keys.filaments });
      navigate(`${basePath}/${o.id}`, { replace: true });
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
    setSubmitted(true);
    const { errors: errs } = validate(orderInputSchema, b);
    // Erros das linhas: agregados numa mensagem
    const lineErr = Object.keys(errs).find((k) => k === 'items') ? errs.items : undefined;
    if (!totals.valid) errs.items = 'Verifique as quantidades (inteiro ≥ 1) e os preços dos produtos.';
    else if (stockShort.length > 0) errs.items = `Só há ${stockMax(stockShort[0]!)} de «${stockShort[0]!.productName}» em stock. Reduza a quantidade.`;
    else if (spoolProblems) errs.items = 'Escolha a bobina de cada filamento.';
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
        title={isEdit && existing.data ? `Editar ${noun} ${formatOrderNumber(existing.data.number)}` : isStock ? 'Novo stock' : 'Nova encomenda'}
        subtitle={
          isStock
            ? 'Produtos a imprimir para ter em stock. Escolha a bobina de cada filamento: o filamento é gasto já e o custo fica o real.'
            : 'Escolha os produtos, cores e bobinas. O stock só é retirado na venda e as bobinas são descontadas quando confirmar a impressão.'
        }
        actions={
          <Button variant="outlined" startIcon={<ArrowBackRounded />} component={Link} to={isEdit ? `${basePath}/${id}` : basePath}>
            {isEdit ? `Voltar ${isStock ? 'ao stock' : 'à encomenda'}` : 'Voltar'}
          </Button>
        }
      />

      {sold && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: 3 }}>
          Esta venda não pode ser alterada. Pode eliminá-la se for preciso.
        </Alert>
      )}

      <Box component="form" onSubmit={submit} noValidate sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 360px' }, alignItems: 'start' }}>
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          {isStock ? (
            <SectionCard title="Stock">
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '220px 1fr' }, alignItems: 'start' }}>
                <Box>
                  <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
                    Data de criação
                  </Typography>
                  <DateField aria-label="Data de criação" value={orderDate} onChange={(v) => setOrderDate(v || todayYmd())} />
                  {errors.orderDate && (
                    <Typography variant="caption" color="error" sx={{ mt: 0.75, display: 'block' }}>
                      {errors.orderDate}
                    </Typography>
                  )}
                </Box>
                <FormField label="Notas (opcional)" placeholder="Ex.: para a feira de sábado" multiline minRows={1} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Box>
            </SectionCard>
          ) : (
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
          )}

          {!isStock && (
            <SectionCard title="Custos adicionais" subtitle="Custos de Custos escolhidos só para esta encomenda: embalagem, portes, fita… O preço unitário pode ser alterado sem mexer no custo original.">
              <OrderCostsField
                value={costLines}
                onChange={setCostLines}
                disabled={sold}
                error={
                  totals.valid
                    ? undefined
                    : costLines.some((c) => orderCostQty(c) <= 0)
                      ? 'Indique uma quantidade maior que 0.'
                      : costLines.some((c) => !Number.isFinite(orderCostUnitCents(c)) || orderCostUnitCents(c) < 0)
                        ? 'Indique um preço unitário válido (≥ 0).'
                        : undefined
                }
              />
            </SectionCard>
          )}

          <SectionCard
            title="Produtos"
            subtitle={isStock ? 'Pesquise e adicione os produtos a imprimir para stock.' : 'Adicione produtos e escolha as cores e bobinas. Pode repetir um produto para definir outras cores e quantidades.'}
          >
            {!sold && !isStock && isEdit && !existing.data?.inventoryFlow && (
              <Tabs value={source} onChange={(_, v) => setSource(v)} sx={{ mb: 2, minHeight: 40, borderBottom: `1px solid ${tokens.border}`, '& .MuiTab-root': { minHeight: 40, textTransform: 'none', fontWeight: 500 } }}>
                <Tab value="new" label="Produtos" icon={<ShoppingBagOutlined sx={{ fontSize: 18 }} />} iconPosition="start" />
                <Tab value="stock" label="Stock" icon={<Inventory2Outlined sx={{ fontSize: 18 }} />} iconPosition="start" />
              </Tabs>
            )}
            {!sold && (source === 'stock' && !isStock ? (
              <StockSearch onSelect={addFromStock} reserved={reservedOf} error={errors.items || undefined} />
            ) : (
              <ProductSearch onSelect={addProduct} error={errors.items || undefined} />
            ))}
            {lines.length === 0 ? (
              <Stack sx={{ alignItems: 'center', py: 4, color: 'text.secondary', gap: 1 }}>
                <ShoppingBagOutlined />
                <Typography variant="body2">Ainda não adicionou produtos.</Typography>
              </Stack>
            ) : (
              <Box sx={{ containerType: 'inline-size' }}>
                <Box sx={{ display: { xs: 'none', '@600': 'grid' }, gap: 1.5, mt: 2.5, gridTemplateColumns: isStock ? STOCK_COLUMNS : COLUMNS }}>
                  {(isStock ? ['', 'Produto', 'Quantidade', ''] : ['', 'Produto', 'Quantidade', 'Preço unitário', 'Valor final', '']).map((h, i) => (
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
                    <Box key={l.key} sx={{ display: 'grid', gap: 1.5, py: 1.5, alignItems: 'center', gridTemplateColumns: { xs: '44px 1fr auto', '@600': isStock ? STOCK_COLUMNS : COLUMNS } }}>
                      <ProductImage url={l.imageUrl} alt={l.productName} size={44} />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                          {l.productName}
                        </Typography>
                        <Typography variant="caption" component="div">
                          {l.stock ? (
                            <Box component="span" sx={{ color: tokens.success, fontWeight: 500 }}>
                              <Inventory2Outlined sx={{ fontSize: 13, verticalAlign: '-2px', mr: 0.5 }} />
                              Do stock
                              {stockAvail.data && ` · ${stockMax(l) === 1 ? '1 disponível' : `${stockMax(l)} disponíveis`}`}
                              {l.stock.colors.length > 0 && (
                                <Box component="span" sx={{ display: 'block', mt: 0.25 }}>
                                  <StockColors colors={l.stock.colors} />
                                </Box>
                              )}
                            </Box>
                          ) : isStock ? (
                            (() => {
                              const c = unitCostOf(l, allocation.perLine[lines.indexOf(l)] ?? null);
                              return `Custo${c.estimated ? ' estimado' : ''}: ${formatCents(c.cents)}/un.`;
                            })()
                          ) : l.catalogPriceCents === null ? (
                            'Produto eliminado do catálogo'
                          ) : (
                            `Preço do produto: ${formatCents(l.catalogPriceCents)}`
                          )}
                          {l.locked && (
                            <Box component="span" sx={{ display: 'block', color: 'text.secondary' }}>
                              Já em «Produtos em stock»: ajuste a quantidade na página Stock.
                            </Box>
                          )}
                          {l.printed && !l.stock && (
                            <Box component="span" sx={{ ml: 1, color: 'success.main', fontWeight: 500 }}>
                              <CheckRounded sx={{ fontSize: 13, verticalAlign: '-2px' }} /> impresso
                            </Box>
                          )}
                        </Typography>
                      </Box>

                      {/* Quantidade */}
                      <Box sx={{ gridColumn: { xs: '2', '@600': 'auto' }, position: 'relative' }}>
                      <Stack direction="row" sx={{ alignItems: 'center' }}>
                        <IconButton size="small" aria-label="Diminuir quantidade" disabled={sold || l.locked || q <= 1} onClick={() => update(l.key, { quantity: String(Math.max(1, q - 1)) })}>
                          <RemoveRounded fontSize="small" />
                        </IconButton>
                        <TextField
                          size="small"
                          value={l.quantity}
                          placeholder="1"
                          disabled={sold || l.locked}
                          error={!mutation.isSuccess && stockShort.includes(l)}
                          onChange={(e) => update(l.key, { quantity: e.target.value.replace(/[^\d]/g, '') })}
                          slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Quantidade de ${l.productName}`, style: { textAlign: 'center' } } }}
                          sx={{ width: 56 }}
                        />
                        <IconButton size="small" aria-label="Aumentar quantidade" disabled={sold || l.locked || (!!l.stock && !!stockAvail.data && q >= stockMax(l))} onClick={() => update(l.key, { quantity: String(q + 1) })}>
                          <AddRounded fontSize="small" />
                        </IconButton>
                      </Stack>
                      {!mutation.isSuccess && stockShort.includes(l) && (
                        <Typography variant="caption" color="error" component="div" sx={{ position: { '@600': 'absolute' }, left: 0, right: 0, textAlign: 'center', whiteSpace: 'nowrap' }}>
                          Máximo {stockMax(l)} em stock
                        </Typography>
                      )}
                      </Box>

                      {/* Preço unitário */}
                      {!isStock && (<>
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
                      </>)}
                      <Tooltip title={l.locked ? 'Já está em «Produtos em stock»: retire-o com o «−» na página Stock' : `Remover ${isStock ? 'do stock' : 'da encomenda'}`}>
                        <Box component="span" sx={{ gridColumn: { xs: 3, '@600': 'auto' }, gridRow: { xs: 1, '@600': 'auto' } }}>
                          <IconButton aria-label={`Remover ${l.productName}`} disabled={sold || l.locked} onClick={() => remove(l.key)} sx={{ color: 'text.secondary' }}>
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

                      {/* Notas do produto: independentes das notas da encomenda */}
                      <Box sx={{ gridColumn: { xs: '1 / -1', '@600': '2 / -1' }, mt: -0.25 }}>
                        <TextField
                          size="small"
                          fullWidth
                          label="Notas do produto (opcional)"
                          placeholder="Ex.: cor preta, gravar nome, embalagem diferente…"
                          multiline
                          minRows={1}
                          value={l.notes}
                          disabled={sold}
                          onChange={(e) => update(l.key, { notes: e.target.value })}
                          slotProps={{ htmlInput: { 'aria-label': `Notas de ${l.productName}`, maxLength: 2000 } }}
                        />
                      </Box>

                      {/* Bobinas de cada filamento: aqui é que se gasta o stock e se sabe o custo real */}
                      <Box sx={{ gridColumn: { xs: '1 / -1', '@600': '2 / -1' }, mt: -0.25 }}>
                        {l.stock ? (
                          <Typography variant="caption">Já impresso: não gasta bobinas. Custo do stock: {formatCents(l.costCents)}/un.</Typography>
                        ) : l.slots ? (
                          <LineFilaments
                            name={l.productName}
                            quantity={Number.isInteger(q) && q >= 1 ? q : 1}
                            slots={l.slots}
                            allocs={allocation.perLine[lines.indexOf(l)] ?? []}
                            options={spoolOptions}
                            spoolsById={spoolsById}
                            availableOf={availableOf}
                            disabled={sold || l.locked}
                            showErrors={submitted}
                            includeEmptySpools
                            allowShort
                            deferred={!isEdit || !!existing.data?.inventoryFlow}
                            onChange={(slots) => update(l.key, { slots })}
                          />
                        ) : (
                          <Typography variant="caption">Linha anterior às bobinas na encomenda: o filamento ficou registado no produto.</Typography>
                        )}
                      </Box>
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
                {isStock ? 'Resumo do stock' : 'Resumo da encomenda'}
              </Typography>
              <Typography variant="subtitle2" sx={{ mt: 0.25 }}>
                {totals.units === 1 ? '1 artigo' : `${totals.units} artigos`} · {lines.length === 1 ? '1 produto' : `${lines.length} produtos`}
              </Typography>
            </Box>
            <Divider />
            <Stack sx={{ px: 2.5, py: 1.5 }} spacing={1.1}>
              {!isStock && (
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2">Total</Typography>
                <Typography className="tabular" sx={{ fontWeight: 600, fontSize: '1.15rem' }}>
                  {formatCents(totals.total)}
                </Typography>
              </Stack>
              )}
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  Custo de produção{totals.estimated ? ' (estimado)' : ''}
                </Typography>
                <Typography variant="body2" className="tabular">
                  {formatCents(totals.cost)}
                </Typography>
              </Stack>
              {totals.estimated && (
                <Typography variant="caption">Fica com o custo real quando escolher as bobinas de todos os filamentos.</Typography>
              )}
              {!isStock && (
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">
                  Ganho estimado
                </Typography>
                <Typography variant="body2" className="tabular" sx={{ fontWeight: 600, color: totals.profit < 0 ? 'error.main' : 'success.main' }}>
                  {formatCents(totals.profit)}
                </Typography>
              </Stack>
              )}
            </Stack>
          </Card>
          {!isEdit && !isStock && (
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
                    : copiesShortage
                      ? `A bobina «${copiesShortage.name}» tem ${formatGrams(copiesShortage.available)}; para ${copyCount} encomendas são precisas ${formatGrams(copiesShortage.need)}. A disponibilidade será verificada ao imprimir.`
                    : copyCount > 1
                      ? `Cria ${copyCount} encomendas separadas, cada uma com o seu número. Total: ${formatCents(totals.total * copyCount)}.`
                      : 'Para criar várias encomendas iguais de uma vez.'
                }
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
              />
            </Card>
          )}
          <Button type="submit" variant="contained" fullWidth size="large" disabled={mutation.isPending || sold || copyCount > 50} sx={{ mt: 2, minHeight: 48, fontSize: '1rem' }}>
            {mutation.isPending ? 'A guardar…' : isEdit ? 'Guardar alterações' : isStock ? 'Criar stock' : copyCount > 1 ? `Criar ${copyCount} encomendas` : 'Criar encomenda'}
          </Button>
        </Box>
      </Box>
    </>
  );
}
