import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { allocateGrams, neededGrams, type ProductFilament, type StockColor, type StockItemDto } from '../../contract';
import { ProductImage } from '../../components/ProductImage';
import { ProductSearch } from '../../components/ProductSearch';
import { useToast } from '../../components/toast';
import { FormField } from '../../components/ui';
import { keys, useFilaments, useInvalidateOrders } from '../../hooks/queries';
import { formatCents } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { hasSpoolProblems, LineFilaments, type Slot, type SlotAlloc } from '../orders/LineFilaments';
import { StockColors } from './StockColors';

const round2 = (n: number) => Math.round(n * 100) / 100;
/** A mesma regra do backend (colorKeyOf): cor da bobina; sem cor, o nome. */
const keyOf = (c: { colorHex: string | null; name: string }) => (c.colorHex ? c.colorHex.toLowerCase() : c.name.trim().toLowerCase());

interface Product {
  id: string;
  name: string;
  imageUrl: string | null;
  /** null = produto eliminado do catálogo. */
  filaments: ProductFilament[] | null;
}

/** Uma cor: as bobinas de cada filamento e quantas unidades. */
interface Entry {
  key: number;
  qty: string;
  slots: Slot[];
}

let seq = 0;
const blankEntry = (filaments: ProductFilament[]): Entry => ({ key: ++seq, qty: '', slots: filaments.map((f) => ({ grams: f.grams, spoolIds: [''], prev: [] })) });
const qtyOf = (e: Entry) => (e.qty.trim() === '' ? 1 : Number(e.qty));
const validQty = (e: Entry) => {
  const n = qtyOf(e);
  return Number.isInteger(n) && n >= 1 ? n : 1;
};

/**
 * Criar stock (produto e, por cor, as bobinas e quantas unidades) ou editar um produto em stock
 * (quantidade e bobinas). O filamento sai das bobinas; ao editar, o das unidades que lá estavam volta
 * e conta como disponível.
 */
export function StockFormDialog({ open, item, onClose }: { open: boolean; item: StockItemDto | null; onClose: () => void }) {
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const qc = useQueryClient();
  const filaments = useFilaments();
  const edit = !!item;
  const [product, setProduct] = useState<Product | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const spoolsById = useMemo(() => new Map((filaments.data ?? []).map((s) => [s.id, s])), [filaments.data]);
  // Bobinas concluídas também se podem escolher: usam-se mas não descontam filamento
  const active = useMemo(() => filaments.data ?? [], [filaments.data]);
  /** Ao editar: o filamento das unidades que estão no stock volta às bobinas de onde saiu. */
  const returned = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of item?.usedFilaments ?? []) for (const s of f.spools) m.set(s.spoolId, round2((m.get(s.spoolId) ?? 0) + s.grams * item!.quantity));
    return m;
  }, [item]);
  const availableOf = useMemo(
    () => (id: string) => {
      const s = spoolsById.get(id);
      if (!s) return 0;
      return round2((s.isActive ? s.currentStockGrams : Number.POSITIVE_INFINITY) + (returned.get(id) ?? 0));
    },
    [spoolsById, returned],
  );

  // Ao abrir: na edição, o produto e as bobinas da última impressão (ou a 1.ª bobina com a mesma cor)
  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    if (!item) {
      setProduct(null);
      setEntries([]);
      return;
    }
    setProduct({ id: item.productId, name: item.productName, imageUrl: item.imageUrl, filaments: item.filaments });
    const sameColor = (c: StockColor | undefined) => (c ? active.find((s) => keyOf(s) === keyOf(c))?.id : undefined);
    setEntries([
      {
        key: ++seq,
        qty: String(item.quantity),
        slots: (item.filaments ?? []).map((f, i) => {
          const used = (item.usedFilaments?.[i]?.spools ?? []).map((s) => s.spoolId).filter((id) => spoolsById.has(id));
          return { grams: f.grams, spoolIds: used.length ? used : [sameColor(item.colors[i]) ?? ''], prev: [] };
        }),
      },
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id, filaments.data]);

  /** Distribui as gramas pelas bobinas, cor a cor (uma bobina pode servir várias cores). */
  const allocs = useMemo(() => {
    const left = new Map<string, number>();
    const avail = (id: string) => (left.has(id) ? left.get(id)! : availableOf(id));
    return entries.map((e) =>
      e.slots.map((slot): SlotAlloc => {
        const need = neededGrams(slot.grams, validQty(e));
        const ids = slot.spoolIds.filter(Boolean);
        const lastAvailable = ids.length ? Math.max(0, avail(ids[ids.length - 1]!)) : 0;
        const r = allocateGrams(need, ids, avail);
        const byId = new Map<string, number>();
        ids.forEach((id, k) => {
          byId.set(id, r.grams[k] ?? 0);
          left.set(id, round2(avail(id) - (r.grams[k] ?? 0)));
        });
        return { need, byId, missing: ids.length ? r.missing : 0, incomplete: ids.length === 0 || slot.spoolIds.some((x) => !x), lastAvailable };
      }),
    );
  }, [entries, availableOf]);

  const qtyErrors = entries.map((e) => {
    const n = qtyOf(e);
    return Number.isInteger(n) && n >= 1 ? '' : 'Quantidade inteira ≥ 1.';
  });
  /** Só bobinas por escolher impedem guardar; falta de filamento é apenas um aviso. */
  const spoolProblems = allocs.some((a) => hasSpoolProblems(a, true));
  const deleted = !!product && product.filaments === null;
  const untracked = (item?.untrackedQuantity ?? 0) > 0;
  const totalUnits = entries.reduce((s, e) => s + validQty(e), 0);

  const body = () =>
    entries.map((e, i) => ({
      quantity: qtyOf(e),
      filaments: e.slots.map((slot, k) => ({
        spools: slot.spoolIds
          .filter(Boolean)
          .map((spoolId) => ({ spoolId, grams: allocs[i]?.[k]?.byId.get(spoolId) ?? 0 }))
          .filter((s) => s.grams > 0),
      })),
    }));

  const mutation = useMutation({
    mutationFn: async () => {
      if (item) return [await api.stock.edit(item.id, body()[0]!)];
      return api.stock.create({ productId: product!.id, entries: body() });
    },
    onSuccess: async (items) => {
      const name = items[0]?.productName ?? product?.name ?? '';
      const message = edit ? `«${name}» atualizado no stock.` : `${totalUnits === 1 ? '1 unidade' : `${totalUnits} unidades`} de «${name}» no stock.`;
      if (items.some((entry) => entry.untrackedQuantity > 0)) toast.info(`${message} Consumo de filamento não integralmente registado.`);
      else toast.success(message);
      await invalidate();
      await qc.invalidateQueries({ queryKey: keys.filaments }); // o stock das bobinas mudou
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = () => {
    setSubmitted(true);
    if (!product || deleted || entries.length === 0 || qtyErrors.some(Boolean) || spoolProblems) return;
    mutation.mutate();
  };

  const patch = (key: number, p: Partial<Entry>) => setEntries((es) => es.map((e) => (e.key === key ? { ...e, ...p } : e)));
  /** Cores escolhidas numa entrada (1.ª bobina de cada filamento). */
  const colorsOf = (e: Entry): StockColor[] =>
    e.slots.map((s) => spoolsById.get(s.spoolIds.find(Boolean) ?? '')).flatMap((s) => (s ? [{ name: s.name, colorHex: s.colorHex }] : []));

  return (
    <Dialog open={open} onClose={mutation.isPending ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="stock-form-title">
      <DialogTitle id="stock-form-title">{edit ? 'Editar produto em stock' : 'Novo stock'}</DialogTitle>
      <DialogContent>
        {!product ? (
          <Box sx={{ pt: 0.5 }}>
            <Typography variant="body2" sx={{ mb: 1.5 }} color="text.secondary">
              Escolha o produto e, para cada cor, as bobinas usadas e quantas unidades tem em stock. O filamento é descontado das bobinas.
            </Typography>
            <ProductSearch
              autoFocus
              error={submitted ? 'Escolha um produto.' : undefined}
              onSelect={(p) => {
                setProduct({ id: p.id, name: p.name, imageUrl: p.imageUrl, filaments: p.filaments });
                setEntries([blankEntry(p.filaments)]);
                setSubmitted(false);
              }}
            />
          </Box>
        ) : (
          <>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
              <ProductImage url={product.imageUrl} alt={product.name} size={44} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography sx={{ fontWeight: 600 }}>{product.name}</Typography>
                {item && (
                  <Typography variant="caption" component="div">
                    Em stock: {item.quantity} · custo {formatCents(item.unitCostCents)}/un.
                  </Typography>
                )}
              </Box>
              {!edit && (
                <Button size="small" onClick={() => setProduct(null)} disabled={mutation.isPending}>
                  Trocar produto
                </Button>
              )}
            </Stack>

            {untracked && !deleted && (
              <Alert severity="warning">Este stock contém peças sem consumo integral registado: ao corrigir, nenhum filamento volta às bobinas.</Alert>
            )}
            {deleted ? (
              <Alert severity="warning">O produto foi eliminado do catálogo: não dá para alterar as bobinas. Use o «−» para retirar unidades.</Alert>
            ) : (
              <Stack spacing={2}>
                {entries.map((e, i) => (
                  <Box key={e.key} role="group" aria-label={`Cor ${i + 1}`} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 2 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                        {edit ? 'Cor e quantidade' : `Cor ${i + 1}`}
                      </Typography>
                      <StockColors colors={colorsOf(e)} />
                      <Box sx={{ flex: 1 }} />
                      {entries.length > 1 && (
                        <Tooltip title="Retirar esta cor">
                          <IconButton size="small" aria-label={`Retirar a cor ${i + 1}`} onClick={() => setEntries((es) => es.filter((x) => x.key !== e.key))}>
                            <CloseRounded fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                    <FormField
                      label="Quantidade em stock"
                      placeholder="1"
                      value={e.qty}
                      onChange={(ev) => patch(e.key, { qty: ev.target.value.replace(/\D/g, '').slice(0, 5) })}
                      error={submitted && !!qtyErrors[i]}
                      helperText={submitted ? qtyErrors[i] : undefined}
                      slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Quantidade da cor ${i + 1}` } }}
                      sx={{ maxWidth: 180, mb: 1.5 }}
                    />
                    <LineFilaments
                      name={`${product.name} (cor ${i + 1})`}
                      quantity={validQty(e)}
                      slots={e.slots}
                      allocs={allocs[i] ?? []}
                      options={active}
                      includeEmptySpools
                      allowShort
                      spoolsById={spoolsById}
                      availableOf={availableOf}
                      disabled={mutation.isPending}
                      showErrors={submitted}
                      onChange={(slots) => patch(e.key, { slots })}
                    />
                  </Box>
                ))}
                {!edit && (
                  <Button variant="outlined" startIcon={<AddRounded />} onClick={() => setEntries((es) => [...es, blankEntry(product.filaments!)])} sx={{ alignSelf: 'flex-start' }}>
                    Adicionar outra cor
                  </Button>
                )}
                {edit && (
                  <>
                    <Typography variant="caption">
                      O filamento das {item!.quantity} unidades que estavam no stock volta às bobinas de onde saiu e o das novas é descontado das bobinas escolhidas.
                    </Typography>
                  </>
                )}
              </Stack>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button variant="contained" onClick={submit} disabled={mutation.isPending || !product || deleted}>
          {mutation.isPending ? 'A guardar…' : edit ? 'Guardar' : `Pôr ${totalUnits} em stock`}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
