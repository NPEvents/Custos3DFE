import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { allocateGrams, neededGrams, type FilamentDto, type StockColor, type StockItemDto } from '../../contract';
import { ProductImage } from '../../components/ProductImage';
import { useToast } from '../../components/toast';
import { FormField } from '../../components/ui';
import { keys, useFilaments, useInvalidateOrders } from '../../hooks/queries';
import { formatCents } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { hasSpoolProblems, LineFilaments, type Slot, type SlotAlloc } from '../orders/LineFilaments';
import { StockColors } from './StockColors';

/** A mesma regra do backend (colorKeyOf): cor da bobina; sem cor, o nome. */
const keyOf = (c: { colorHex: string | null; name: string }) => (c.colorHex ? c.colorHex.toLowerCase() : c.name.trim().toLowerCase());
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * +N / −N num produto em stock, com opção de registar peças existentes sem consumo de bobina.
 */
export function StockAdjustDialog({ item, mode, onClose }: { item: StockItemDto | null; mode: 'add' | 'remove'; onClose: () => void }) {
  const toast = useToast();
  const invalidate = useInvalidateOrders();
  const qc = useQueryClient();
  const filaments = useFilaments();
  const [qty, setQty] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [existing, setExisting] = useState(false);
  const add = mode === 'add';
  const n = qty.trim() === '' ? 1 : Number(qty);

  const spoolsById = useMemo(() => new Map((filaments.data ?? []).map((s) => [s.id, s])), [filaments.data]);
  const availableOf = useMemo(() => (id: string) => {
    const s = spoolsById.get(id);
    if (!s) return 0;
    // Bobina concluída: pode ser usada, mas não desconta filamento
    return s.isActive ? s.currentStockGrams : Number.POSITIVE_INFINITY;
  }, [spoolsById]);
  /** Bobinas com a cor de cada filamento deste stock (concluídas incluídas, sem desconto). */
  const slotOptions = useMemo(() => {
    const all = filaments.data ?? [];
    return (i: number): FilamentDto[] => {
      const want: StockColor | undefined = item?.colors[i];
      return want ? all.filter((s) => keyOf({ colorHex: s.colorHex, name: s.name }) === keyOf(want)) : all;
    };
  }, [filaments.data, item]);

  useEffect(() => {
    setExisting(false);
  }, [item?.id, mode]);

  // Ao abrir: quantidade vazia (= 1) e, em cada filamento, uma bobina da cor, preferindo as que têm stock.
  useEffect(() => {
    if (!item) return;
    setQty('');
    setSubmitted(false);
    setSlots((item.filaments ?? []).map((f, i) => ({ grams: f.grams, spoolIds: [slotOptions(i).find((s) => availableOf(s.id) > 0)?.id ?? slotOptions(i)[0]?.id ?? ''], prev: [] })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, mode, filaments.data]);

  const allocs = useMemo((): SlotAlloc[] => {
    const left = new Map<string, number>();
    const avail = (id: string) => (left.has(id) ? left.get(id)! : availableOf(id));
    const q = Number.isInteger(n) && n >= 1 ? n : 1;
    return slots.map((slot) => {
      const need = neededGrams(slot.grams, q);
      const ids = slot.spoolIds.filter(Boolean);
      const lastAvailable = ids.length ? Math.max(0, avail(ids[ids.length - 1]!)) : 0;
      const r = allocateGrams(need, ids, avail);
      const byId = new Map<string, number>();
      ids.forEach((id, k) => {
        byId.set(id, r.grams[k] ?? 0);
        left.set(id, round2(avail(id) - (r.grams[k] ?? 0)));
      });
      return { need, byId, missing: ids.length ? r.missing : 0, incomplete: ids.length === 0 || slot.spoolIds.some((x) => !x), lastAvailable };
    });
  }, [slots, n, availableOf]);

  const qtyError = !Number.isInteger(n) || n < 1 ? 'Quantidade inteira ≥ 1.' : !add && item && n > item.quantity ? `Só há ${item.quantity} em stock.` : '';
  const spoolError = add && !existing && hasSpoolProblems(allocs, true);

  const mutation = useMutation({
    mutationFn: () =>
      api.stock.adjust(item!.id, {
        delta: add ? n : -n,
        existing: add && existing,
        filaments: add && !existing
          ? slots.map((slot, i) => ({
              spools: slot.spoolIds
                .filter(Boolean)
                .map((spoolId) => ({ spoolId, grams: allocs[i]?.byId.get(spoolId) ?? 0 }))
                .filter((s) => s.grams > 0),
            }))
          : null,
      }),
    onSuccess: async (updated) => {
      const message = add
        ? `+${n} «${updated.productName}» no stock (agora ${updated.quantity}).`
        : updated.quantity === 0
          ? `«${updated.productName}» saiu do stock.`
          : `−${n} «${updated.productName}» (agora ${updated.quantity}).`;
      if (add && !existing && updated.untrackedQuantity > 0) toast.info(`${message} Consumo de filamento não integralmente registado.`);
      else toast.success(message);
      await invalidate();
      if (add && !existing) await qc.invalidateQueries({ queryKey: keys.filaments });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = () => {
    setSubmitted(true);
    if (qtyError || spoolError) return;
    mutation.mutate();
  };

  return (
    <Dialog open={!!item} onClose={mutation.isPending ? undefined : onClose} maxWidth={add ? 'sm' : 'xs'} fullWidth aria-labelledby="stock-adjust-title">
      <DialogTitle id="stock-adjust-title">{add ? 'Adicionar ao stock' : 'Retirar do stock'}</DialogTitle>
      {item && (
        <DialogContent>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
            <ProductImage url={item.imageUrl} alt={item.productName} size={44} />
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }}>{item.productName}</Typography>
              <StockColors colors={item.colors} />
              <Typography variant="caption" component="div">
                Em stock: {item.quantity} · custo {formatCents(item.unitCostCents)}/un.
              </Typography>
            </Box>
          </Stack>
          <FormField
            label={add ? 'Quantas unidades adicionar?' : 'Quantas unidades retirar?'}
            placeholder="1"
            autoFocus
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 5))}
            error={submitted && !!qtyError}
            helperText={(submitted && qtyError) || (add ? (existing ? 'Usa o custo unitário atual deste stock.' : 'O filamento é descontado das bobinas escolhidas.') : 'Ex.: partiu-se ou foi oferecido. O filamento não volta às bobinas.')}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
          />
          {add && (
            <FormControlLabel
              control={<Checkbox checked={existing} onChange={(e) => setExisting(e.target.checked)} disabled={mutation.isPending} />}
              label="Peças já existentes, sem descontar bobina"
            />
          )}
          {add && existing && (
            <Alert severity="info" sx={{ mt: 1 }}>
              Não regista consumo de filamento nem eletricidade. A edição das bobinas fica indisponível enquanto estas peças estiverem no stock; ao retirar ou vender, estas saem primeiro.
            </Alert>
          )}
          {add && !existing && item.filaments === null && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              O produto foi eliminado do catálogo: não dá para imprimir mais.
            </Alert>
          )}
          {add && !existing && item.filaments && (
            <Box sx={{ mt: 2 }}>
              <LineFilaments
                name={item.productName}
                quantity={Number.isInteger(n) && n >= 1 ? n : 1}
                slots={slots}
                allocs={allocs}
                options={[]}
                includeEmptySpools
                allowShort
                slotOptions={slotOptions}
                spoolsById={spoolsById}
                availableOf={availableOf}
                disabled={mutation.isPending}
                showErrors={submitted}
                onChange={setSlots}
              />
              {slots.some((_, i) => slotOptions(i).length === 0) && (
                <Alert severity="warning" sx={{ mt: 1.5 }}>
                  Não há bobinas por concluir com a cor de algum dos filamentos ({item.colors.map((c) => c.name).join(', ')}). Adicione uma bobina dessa cor em Filamentos.
                </Alert>
              )}
            </Box>
          )}
        </DialogContent>
      )}
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
        <Button variant="contained" color={add ? 'primary' : 'error'} onClick={submit} disabled={mutation.isPending || (add && !existing && item?.filaments === null)}>
          {mutation.isPending ? 'A guardar…' : add ? `Adicionar ${Number.isInteger(n) && n >= 1 ? n : ''}`.trim() : `Retirar ${Number.isInteger(n) && n >= 1 ? n : ''}`.trim()}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
