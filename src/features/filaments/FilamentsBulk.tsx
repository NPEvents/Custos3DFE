import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import { Box, Button, ButtonBase, IconButton, MenuItem, Popover, Stack, TextField, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { BulkBar, BulkButton, useBulk, type Selection } from '../../components/bulk';
import { ColorDot, FilamentColorPicker } from '../../components/color';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../components/toast';
import { DecimalField, FormField } from '../../components/ui';
import { catalogSpoolName, filamentBulkCreateSchema, filamentBulkUpdateSchema, findCatalogColor, stockMovementInputSchema, type FilamentBulkChanges, type FilamentDto } from '../../contract';
import { useInvalidateFilaments } from '../../hooks/queries';
import { numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { decimalOr, eurosTextToCents, formatNumber, parseDecimal } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { PersonSplitField, divideEquallyCents, type SplitDraft } from '../../components/PersonSplitField';
import { DialogShell, movementOptions } from './FilamentDialogs';

const count = (n: number) => (n === 1 ? '1 bobina' : `${n} bobinas`);

// ---------------------------------------------------------------------------
// Registar uma compra: várias cores e quantidades de uma vez
// ---------------------------------------------------------------------------

interface Line {
  key: number;
  colorCode: string | null;
  quantity: string;
}
let seq = 0;
const newLine = (): Line => ({ key: ++seq, colorCode: null, quantity: '' });

function LineColor({ code }: { code: string | null }) {
  const c = findCatalogColor(code);
  return (
    <>
      <ColorDot hex={c?.hex} size={22} />
      <Typography variant="body2" noWrap color={c ? 'text.primary' : 'text.secondary'}>
        {c ? `${c.name} · ${c.type} · ${c.code}` : 'Escolher cor'}
      </Typography>
    </>
  );
}

type Picking = { key: number; anchor: HTMLElement; up: boolean; maxHeight: number };

/**
 * O seletor fica preso ao botão e não se mexe quando aparecem as cores: abre para baixo com a altura
 * que lá houver (o resto ganha scroll). Só sem espaço em baixo abre para cima, já com a altura final.
 */
function pickingAt(key: number, anchor: HTMLElement): Picking {
  const MARGIN = 16;
  const r = anchor.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - MARGIN;
  const above = r.top - MARGIN;
  const up = below < 240 && above > below;
  return { key, anchor, up, maxHeight: Math.floor(up ? Math.min(above, 560) : below) };
}

export function FilamentPurchaseDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const blank = { price: '', factor: '', weight: '', threshold: '' };
  const [f, setF] = useState(blank);
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [paidBy, setPaidBy] = useState<SplitDraft[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [picking, setPicking] = useState<Picking | null>(null);
  const toast = useToast();
  const refresh = useInvalidateFilaments();

  useEffect(() => {
    if (!open) return;
    setF(blank);
    setLines([newLine()]);
    setPaidBy([]);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const qty = (l: Line) => decimalOr(l.quantity, 1);
  const total = lines.reduce((s, l) => s + (qty(l) || 0), 0);
  // Valor de cada bobina (preço por kg × peso) e o total de todas as bobinas desta compra
  const weightGrams = decimalOr(f.weight, 1000);
  const priceCents = eurosTextToCents(f.price);
  const spoolCents = priceCents !== null && Number.isFinite(priceCents) && priceCents >= 0 && weightGrams > 0 ? Math.round((priceCents * weightGrams) / 1000) : null;
  const totalCents = spoolCents !== null ? spoolCents * Math.max(1, Math.round(total)) : null;
  // Os valores são guardados por bobina: o total da compra é dividido pelas pessoas e repartido por cada bobina.
  const perSpool = (amount: number) => (total > 0 ? Math.round(amount / Math.max(1, Math.round(total))) : amount);
  const setPrice = (value: string) => {
    setF((s) => ({ ...s, price: value }));
    const cents = eurosTextToCents(value);
    if (cents !== null && Number.isFinite(cents) && cents >= 0 && weightGrams > 0 && paidBy.length > 0 && total > 0) {
      setPaidBy(divideEquallyCents(Math.round((cents * weightGrams) / 1000) * Math.round(total), paidBy.map((p) => p.personId)));
    }
  };
  const patch = (key: number, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const picked = lines.find((l) => l.key === picking?.key);
  /** Uma linha nova abre no tipo da última cor escolhida. */
  const lastType = findCatalogColor(lines.filter((l) => l.colorCode).at(-1)?.colorCode)?.type ?? null;

  const mutation = useMutation({
    mutationFn: api.filaments.bulkCreate,
    onSuccess: async (r) => {
      toast.success(`${count(r.created)} ${r.created === 1 ? 'criada' : 'criadas'}.`);
      onClose();
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      items: lines.map((l) => ({
        name: l.colorCode ? catalogSpoolName(findCatalogColor(l.colorCode)!) : '',
        colorCode: l.colorCode,
        pricePerKgCents: numOrNaN(eurosTextToCents(f.price)),
        efficiencyFactor: decimalOr(f.factor, 1.1),
        initialWeightGrams: decimalOr(f.weight, 1000),
        lowStockThresholdGrams: decimalOr(f.threshold, 100),
        quantity: qty(l),
        paidBy: paidBy.filter((p) => p.amountCents > 0).map((p) => ({ personId: p.personId, amountCents: perSpool(p.amountCents) })),
      })),
    };
    const r = filamentBulkCreateSchema.safeParse(body);
    // A soma por bobina tem de ser o valor da bobina (quando se dividiu pelo total, cada linha reparte-o)
    if (r.success && spoolCents !== null && total > 0) {
      const perLine = body.items[0]!.paidBy.reduce((sum, p) => sum + p.amountCents, 0);
      if (body.items[0]!.paidBy.length > 0 && perLine !== spoolCents) {
        setErrors({ paidBy: 'A soma dos valores por pessoa tem de ser igual ao valor de cada bobina.' });
        return;
      }
    }
    const errs: FieldErrors = {};
    // Os campos comuns repetem-se em todas as linhas: basta mostrar o primeiro erro de cada.
    for (const i of r.error?.issues ?? []) {
      const field = String(i.path[2] ?? 'items');
      errs[field === 'name' ? 'lines' : field] ??= field === 'name' ? 'Escolha a cor de cada linha.' : i.message;
    }
    if (!f.price.trim()) errs.pricePerKgCents = 'Obrigatório: indique o preço por kg.';
    setErrors(errs);
    if (r.success) mutation.mutate(body);
  };

  const field = (k: keyof typeof f, apiKey: string) => ({
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value })),
    error: !!errors[apiKey],
    helperText: errors[apiKey],
  });
  const lineError = errors.lines ?? errors.quantity ?? errors.items;

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      title="Registar compra de filamentos"
      subtitle="Cria várias bobinas de uma vez, da mesma cor ou de cores diferentes."
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A criar…' : `Criar ${count(total)}`}
          </Button>
        </>
      }
    >
      <Stack spacing={3}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <DecimalField label="Preço por kg (€)" placeholder="Ex.: 18,00" {...field('price', 'pricePerKgCents')} onChange={(e) => setPrice(e.target.value)} helperText={errors.pricePerKgCents ?? 'Obrigatório.'} />
          <DecimalField label="Peso por bobina (g)" placeholder="1000" {...field('weight', 'initialWeightGrams')} />
          <DecimalField label="Fator de eficiência" placeholder="1,1" {...field('factor', 'efficiencyFactor')} />
          <DecimalField label="Aviso stock baixo (g)" placeholder="100" {...field('threshold', 'lowStockThresholdGrams')} />
        </Box>
        <PersonSplitField
          label={`Quem pagou ${total > 1 ? `(${Math.round(total)} bobinas)` : 'a bobina'}`}
          totalCents={totalCents}
          splits={paidBy}
          onChange={setPaidBy}
          error={errors.paidBy}
          hint={
            totalCents !== null
              ? `Valor total da compra: ${formatNumber(totalCents / 100, 2, 2)} € (preço por kg × peso × quantidade de bobinas). Cada bobina fica com a sua parte.`
              : 'Preencha o preço por kg para o valor ser dividido automaticamente.'
          }
        />

        <Box>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
            Cores e quantidades
          </Typography>
          <Stack spacing={1}>
            {lines.map((l, i) => (
              <Stack key={l.key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <ButtonBase
                  aria-label={`Escolher a cor da linha ${i + 1}`}
                  onClick={(e) => setPicking(pickingAt(l.key, e.currentTarget))}
                  aria-haspopup="dialog"
                  sx={{ flex: 1, minWidth: 0, height: 45, px: 1.5, gap: 1.25, justifyContent: 'flex-start', borderRadius: 2, border: `1px solid ${tokens.border}`, bgcolor: 'background.paper' }}
                >
                  <LineColor code={l.colorCode} />
                </ButtonBase>
                <TextField
                  size="small"
                  placeholder="1"
                  value={l.quantity}
                  onChange={(e) => patch(l.key, { quantity: e.target.value.replace(/\D/g, '') })}
                  slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Quantidade da linha ${i + 1}`, style: { textAlign: 'center' } } }}
                  sx={{ width: 76, flexShrink: 0 }}
                />
                <IconButton aria-label={`Remover a linha ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                  <DeleteOutlineRounded fontSize="small" />
                </IconButton>
              </Stack>
            ))}
          </Stack>
          {lineError && (
            <Typography variant="caption" color="error" component="p" sx={{ mt: 1 }}>
              {lineError}
            </Typography>
          )}
          <Button size="small" variant="outlined" startIcon={<AddRounded />} sx={{ mt: 1.5 }} onClick={() => setLines((ls) => [...ls, newLine()])}>
            Adicionar cor
          </Button>
          <Typography variant="caption" component="p" sx={{ mt: 1.5 }}>
            O nome é «tipo + cor». Com mais de uma bobina da mesma cor, são numeradas («PLA Basic Black — Bobina 1», «— Bobina 2»…), continuando a numeração existente.
          </Typography>
        </Box>
      </Stack>

      <Popover
        open={!!picking}
        anchorEl={picking?.anchor ?? null}
        onClose={() => setPicking(null)}
        anchorOrigin={{ vertical: picking?.up ? 'top' : 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: picking?.up ? 'bottom' : 'top', horizontal: 'left' }}
        slotProps={{ paper: { sx: { p: 2, width: 360, maxWidth: '100%', ...(picking?.up ? { height: picking.maxHeight } : { maxHeight: picking?.maxHeight }), overflowY: 'auto', borderRadius: 3 } } }}
      >
        {picked && (
          <FilamentColorPicker
            value={picked.colorCode}
            initialType={findCatalogColor(picked.colorCode)?.type ?? lastType}
            onChange={(c) => {
              patch(picked.key, { colorCode: c.code });
              setPicking(null);
            }}
          />
        )}
      </Popover>
    </DialogShell>
  );
}

// ---------------------------------------------------------------------------
// Ações sobre as bobinas selecionadas
// ---------------------------------------------------------------------------

export function FilamentsBulkBar({ filaments, selection }: { filaments: FilamentDto[]; selection: Selection }) {
  const [dialog, setDialog] = useState<'movement' | 'edit' | 'conclude' | null>(null);
  const [edit, setEdit] = useState({ price: '', factor: '', threshold: '' });
  const [move, setMove] = useState({ kind: 'in', qty: '', reason: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const bulk = useBulk(selection, useInvalidateFilaments(), () => setDialog(null));
  const selected = filaments.filter((f) => selection.has(f.id));
  const close = () => setDialog(null);
  const setActive = (isActive: boolean) =>
    bulk.mutate({ run: (ids) => api.filaments.bulkUpdate(ids, { isActive }), done: (n) => `${count(n)} ${isActive ? 'reaberta' : 'concluída'}${n === 1 ? '' : 's'}.` });

  const submitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = (s: string) => parseDecimal(s) ?? undefined;
    const changes: FilamentBulkChanges = {
      pricePerKgCents: eurosTextToCents(edit.price) ?? undefined,
      efficiencyFactor: num(edit.factor),
      lowStockThresholdGrams: num(edit.threshold),
    };
    const r = filamentBulkUpdateSchema.shape.changes.safeParse(changes);
    setErrors(Object.fromEntries((r.error?.issues ?? []).map((i) => [String(i.path[0] ?? '_'), i.message])));
    if (r.success) bulk.mutate({ run: (ids) => api.filaments.bulkUpdate(ids, changes), done: (n) => `${count(n)} ${n === 1 ? 'alterada' : 'alteradas'}.` });
  };

  const submitMove = (e: React.FormEvent) => {
    e.preventDefault();
    const opt = movementOptions.find((o) => o.value === move.kind)!;
    const n = numOrNaN(parseDecimal(move.qty));
    const movement = { movementType: opt.type, quantityGrams: n * opt.sign, reason: move.reason };
    const { errors: errs } = validate(stockMovementInputSchema, movement);
    if (!(n > 0)) errs.quantityGrams = 'Indique uma quantidade positiva em gramas.';
    setErrors(errs);
    if (Object.keys(errs).length === 0) bulk.mutate({ run: (ids) => api.filaments.bulkMovement(ids, movement), done: (k) => `Movimento registado em ${count(k)}.` });
  };

  const actions = (label: string) => (
    <>
      <Button variant="outlined" onClick={close} disabled={bulk.isPending}>
        Cancelar
      </Button>
      <Button type="submit" variant="contained" disabled={bulk.isPending}>
        {bulk.isPending ? 'A processar…' : label}
      </Button>
    </>
  );

  return (
    <>
      <BulkBar selection={selection} noun={['bobina', 'bobinas']}>
        <BulkButton
          startIcon={<SwapVertRounded />}
          onClick={() => {
            setMove({ kind: 'in', qty: '', reason: '' });
            setErrors({});
            setDialog('movement');
          }}
        >
          Movimento de stock
        </BulkButton>
        <BulkButton
          startIcon={<EditOutlined />}
          onClick={() => {
            setEdit({ price: '', factor: '', threshold: '' });
            setErrors({});
            setDialog('edit');
          }}
        >
          Editar
        </BulkButton>
        {selected.some((f) => !f.isActive) && (
          <BulkButton startIcon={<ReplayRounded />} disabled={bulk.isPending} onClick={() => setActive(true)}>
            Reabrir
          </BulkButton>
        )}
        {selected.some((f) => f.isActive) && (
          <BulkButton startIcon={<TaskAltRounded />} disabled={bulk.isPending} onClick={() => setDialog('conclude')}>
            Concluir
          </BulkButton>
        )}
      </BulkBar>

      <ConfirmDialog open={dialog === 'conclude'} title={`Concluir ${count(selected.length)}?`} confirmLabel="Concluir" busy={bulk.isPending} onClose={close} onConfirm={() => setActive(false)}>
        O stock passa a 0 g e deixam de aparecer ao criar produtos. Se as reabrir, voltam ao stock que tinham.
      </ConfirmDialog>

      <DialogShell open={dialog === 'movement'} onClose={close} busy={bulk.isPending} onSubmit={submitMove} maxWidth="xs" title="Movimento de stock" subtitle={`O mesmo movimento em ${count(selected.length)}.`} actions={actions('Registar movimento')}>
        <Stack spacing={2.5}>
          <FormField label="Tipo de movimento" select value={move.kind} onChange={(e) => setMove((m) => ({ ...m, kind: e.target.value }))}>
            {movementOptions.map((o) => (
              <MenuItem key={o.value} value={o.value}>
                {o.label}
              </MenuItem>
            ))}
          </FormField>
          <DecimalField label="Quantidade por bobina (g)" placeholder="0" value={move.qty} onChange={(e) => setMove((m) => ({ ...m, qty: e.target.value }))} error={!!errors.quantityGrams} helperText={errors.quantityGrams} />
          <FormField label="Motivo" placeholder="Ex.: acerto de inventário" value={move.reason} onChange={(e) => setMove((m) => ({ ...m, reason: e.target.value }))} error={!!errors.reason} helperText={errors.reason} />
        </Stack>
      </DialogShell>

      <DialogShell open={dialog === 'edit'} onClose={close} busy={bulk.isPending} onSubmit={submitEdit} maxWidth="xs" title={`Editar ${count(selected.length)}`} subtitle="Só são alterados os campos que preencher. Os produtos já registados mantêm os seus valores." actions={actions('Guardar')}>
        <Stack spacing={2.5}>
          <DecimalField label="Preço por kg (€)" placeholder="Não alterar" value={edit.price} onChange={(e) => setEdit((s) => ({ ...s, price: e.target.value }))} error={!!errors.pricePerKgCents} helperText={errors.pricePerKgCents} />
          <DecimalField label="Fator de eficiência" placeholder="Não alterar" value={edit.factor} onChange={(e) => setEdit((s) => ({ ...s, factor: e.target.value }))} error={!!errors.efficiencyFactor} helperText={errors.efficiencyFactor} />
          <DecimalField label="Aviso de stock baixo (g)" placeholder="Não alterar" value={edit.threshold} onChange={(e) => setEdit((s) => ({ ...s, threshold: e.target.value }))} error={!!errors.lowStockThresholdGrams} helperText={errors.lowStockThresholdGrams ?? errors._} />
        </Stack>
      </DialogShell>
    </>
  );
}
