import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ShoppingBasketOutlined from '@mui/icons-material/ShoppingBasketOutlined';
import { Box, Button, Card, Divider, IconButton, InputAdornment, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Pill, StatTile } from '../../components/status';
import { useToast } from '../../components/toast';
import { DecimalField, EmptyState, ErrorState, FormField, LoadingState, PageHeader } from '../../components/ui';
import { costInputSchema, unitCostCents, type CostDto, type CostStatus } from '../../contract';
import { PersonSplitField, divideEquallyCents, draftFromRefs, splitsSum, type SplitDraft } from '../../components/PersonSplitField';
import { PaidByCell } from '../../components/PaidByCell';
import { useQueryClient } from '@tanstack/react-query';
import { keys } from '../../hooks/queries';
import { useCosts, useInvalidateCosts, usePersons } from '../../hooks/queries';
import { apiFieldErrors, numOrNaN, validate, type FieldErrors } from '../../lib/forms';
import { centsToInputText, eurosTextToCents, formatCents, formatNumber, formatUnitCost, matchesSearch, parseDecimal, toInputText } from '../../lib/format';
import { api, errorMessage } from '../../services/api';
import { tokens } from '../../theme/theme';
import { DialogShell } from '../filaments/FilamentDialogs';

const blank = { name: '', quantity: '', store: '', total: '' };

function PaidByLabel({ paidBy }: { paidBy: CostDto['paidBy'] }) {
  if (paidBy.length === 0) return <span>—</span>;
  if (paidBy.length === 1) return <span>{paidBy[0]!.name}</span>;
  return (
    <Tooltip title={paidBy.map((p) => `${p.name}: ${formatCents(p.amountCents)}`).join(' · ')}>
      <span>
        {paidBy.map((p) => `${p.name} ${formatCents(p.amountCents)}`).join(' + ')}
      </span>
    </Tooltip>
  );
}

const STATUS: Record<CostStatus, { label: string; bg: string; fg: string; border: string }> = {
  active: { label: 'Ativo', bg: tokens.successSoft, fg: tokens.success, border: '#b7e4cf' },
  exhausted: { label: 'Esgotado', bg: tokens.warningSoft, fg: tokens.warning, border: tokens.warningBorder },
  liquidated: { label: 'Liquidado', bg: '#f3f4f6', fg: '#4b5563', border: '#dcdfe4' },
};

function CostDialog({ open, cost, onClose }: { open: boolean; cost: CostDto | null; onClose: () => void }) {
  const [f, setF] = useState(blank);
  const [paidBy, setPaidBy] = useState<SplitDraft[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const toast = useToast();
  const refresh = useInvalidateCosts();

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(cost ? { name: cost.name, quantity: toInputText(cost.quantity), store: cost.store ?? '', total: centsToInputText(cost.totalCents) } : blank);
    setPaidBy(cost ? draftFromRefs(cost.paidBy) : []);
  }, [open, cost]);

  const payload = () => ({
    name: f.name,
    quantity: numOrNaN(parseDecimal(f.quantity)),
    store: f.store || null,
    totalCents: numOrNaN(eurosTextToCents(f.total)),
    paidBy,
  });
  const { quantity, totalCents } = payload();
  const unit = quantity > 0 && totalCents >= 0 ? unitCostCents(totalCents, quantity) : null;

  // Ao mudar o total, quem já está escolhido volta a dividir por igual (mantém a soma certa)
  const setTotal = (value: string) => {
    setF((s) => ({ ...s, total: value }));
    const cents = eurosTextToCents(value);
    if (cents !== null && Number.isFinite(cents) && cents >= 0 && paidBy.length > 0) setPaidBy(divideEquallyCents(cents, paidBy.map((p) => p.personId)));
  };

  const mutation = useMutation({
    mutationFn: (b: ReturnType<typeof payload>) => (cost ? api.costs.update(cost.id, b) : api.costs.create(b)),
    onSuccess: async () => {
      toast.success(cost ? 'Custo atualizado.' : 'Custo criado.');
      onClose();
      await refresh();
    },
    onError: (e) => {
      setErrors(apiFieldErrors(e));
      toast.error(errorMessage(e));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const b = payload();
    const { errors: errs } = validate(costInputSchema, b);
    if (Number.isNaN(b.quantity)) errs.quantity = 'Indique a quantidade comprada.';
    if (Number.isNaN(b.totalCents)) errs.totalCents = 'Indique o valor final.';
    if (!Number.isNaN(b.totalCents) && b.paidBy.length > 0 && splitsSum(b.paidBy) !== b.totalCents) errs.paidBy = 'A soma dos valores por pessoa tem de ser igual ao valor final.';
    setErrors(errs);
    if (Object.keys(errs).length === 0) mutation.mutate(b);
  };

  const field = (k: keyof typeof f, apiKey: string = k) => ({
    name: `cost-${k}`,
    value: f[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value })),
    error: !!errors[apiKey],
    helperText: errors[apiKey],
  });

  return (
    <DialogShell
      open={open}
      onClose={onClose}
      busy={mutation.isPending}
      onSubmit={submit}
      title={cost ? 'Editar custo' : 'Novo custo'}
      subtitle={cost ? 'Os produtos já registados mantêm o preço anterior até serem recalculados.' : 'Sacas, caixas, marcadores, cola, velas, peças para porta-chaves…'}
      actions={
        <>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={mutation.isPending}>
            {mutation.isPending ? 'A guardar…' : cost ? 'Guardar alterações' : 'Criar custo'}
          </Button>
        </>
      }
    >
      <Stack spacing={2.5}>
        <FormField label="Nome" placeholder="Ex.: Argolas para porta-chaves" autoFocus {...field('name')} />
        <FormField label="Onde foi comprado (opcional)" placeholder="Ex.: Amazon, loja do bairro…" {...field('store')} />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
          <DecimalField label="Quantidade" placeholder="0" {...field('quantity')} />
          <DecimalField label="Valor final (€)" placeholder="0,00" {...field('total', 'totalCents')} onChange={(e) => setTotal(e.target.value)} />
          <Box>
            <Typography component="div" variant="body2" sx={{ fontWeight: 500, mb: 0.75 }}>
              Preço por unidade
            </Typography>
            <Box
              role="status"
              aria-label="Preço por unidade"
              className="tabular"
              sx={{ height: 45, px: 1.75, display: 'flex', alignItems: 'center', borderRadius: 2, border: `1px solid ${tokens.border}`, bgcolor: tokens.surfaceMuted, fontWeight: 600 }}
            >
              {unit === null ? '—' : formatUnitCost(unit)}
            </Box>
          </Box>
        </Box>
        <PersonSplitField
          label="Quem pagou"
          totalCents={totalCents >= 0 ? totalCents : null}
          splits={paidBy}
          onChange={setPaidBy}
          error={errors.paidBy}
          hint="Escolha uma ou várias pessoas e divida o valor por elas."
        />
      </Stack>
    </DialogShell>
  );
}

export function CostsPage() {
  const { data, isLoading, error, refetch } = useCosts();
  const { data: persons } = usePersons();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ open: boolean; cost: CostDto | null }>({ open: false, cost: null });
  const [removing, setRemoving] = useState<CostDto | null>(null);
  const [liquidating, setLiquidating] = useState<CostDto | null>(null);
  const toast = useToast();
  const refresh = useInvalidateCosts();
  const remove = useMutation({
    mutationFn: (id: string) => api.costs.remove(id),
    onSuccess: async () => {
      setRemoving(null);
      toast.success('Custo eliminado.');
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const qc = useQueryClient();
  // Troca rápida de quem pagou a partir da listagem (mantém o resto do custo)
  const savePaidBy = async (c: CostDto, splits: SplitDraft[]) => {
    await api.costs.update(c.id, { name: c.name, quantity: c.quantity, store: c.store ?? null, totalCents: c.totalCents, paidBy: splits });
    toast.success(`«${c.name}»: pagou ${splits.length === 0 ? 'ninguém' : splits.map((s) => `${names.get(s.personId) ?? '—'}`).join(' + ')}.`.replace(/\s+$/, ''));
    await Promise.all([qc.invalidateQueries({ queryKey: keys.costs }), qc.invalidateQueries({ queryKey: keys.dashboard }), qc.invalidateQueries({ queryKey: keys.persons })]);
  };
  const names = new Map((persons ?? []).map((p) => [p.id, p.name]));
  const liquidate = useMutation({
    mutationFn: ({ id, liquidated }: { id: string; liquidated: boolean }) => api.costs.setLiquidated(id, liquidated),
    onSuccess: async (c) => {
      setLiquidating(null);
      toast.success(c.status === 'liquidated' ? `«${c.name}» liquidado.` : `«${c.name}» reaberto.`);
      await refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  // Ativos primeiro; dentro de cada grupo, por nome (ordem da API)
  const rows = (data ?? [])
    .filter((c) => matchesSearch(`${c.name} ${c.store ?? ''}`, search))
    .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'));
  const total = rows.reduce((s, c) => s + c.totalCents, 0);
  const all = data ?? [];
  const totalAll = all.reduce((s, c) => s + c.totalCents, 0);
  const usedAll = all.reduce((s, c) => s + c.usedCents, 0);
  const activeCount = all.filter((c) => c.status === 'active').length;
  const create = (
    <Button variant="contained" startIcon={<AddRounded />} onClick={() => setEditing({ open: true, cost: null })}>
      Novo custo
    </Button>
  );

  return (
    <>
      <PageHeader title="Custos" subtitle="Material de apoio às impressões. Pode ser associado aos produtos como extra." actions={data && data.length > 0 ? create : undefined} />
      {isLoading && <LoadingState />}
      {error && <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />}
      {data && data.length === 0 && (
        <EmptyState
          icon={<ShoppingBasketOutlined />}
          title="Ainda não há custos"
          description="Registe o que compra para as impressões: sacas, caixas, marcadores, cola, velas…"
          action={create}
        />
      )}
      {data && data.length > 0 && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, mb: 2.5 }}>
          <Card sx={{ p: 2.5 }}>
            <StatTile label="Custos totais" value={formatCents(totalAll)} hint={all.length === 1 ? '1 custo registado' : `${all.length} custos registados`} icon={<AccountBalanceWalletOutlined fontSize="small" />} />
          </Card>
          <Card sx={{ p: 2.5 }}>
            <StatTile
              label="Custos ativos"
              value={formatCents(totalAll - usedAll)}
              hint={`Ainda por usar · ${activeCount === 1 ? '1 custo com unidades' : `${activeCount} custos com unidades`}`}
              icon={<Inventory2Outlined fontSize="small" />}
              color={tokens.success}
            />
          </Card>
          <Card sx={{ p: 2.5 }}>
            <StatTile label="Custos liquidados" value={formatCents(usedAll)} hint="Já usados nas encomendas ou marcados como liquidados" icon={<TaskAltRounded fontSize="small" />} />
          </Card>
        </Box>
      )}
      {data && data.length > 0 && (
        <Card>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ p: 2, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
            <TextField
              size="small"
              placeholder="Pesquisar por nome ou loja…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              sx={{ flex: 1, maxWidth: { sm: 420 } }}
              slotProps={{
                htmlInput: { 'aria-label': 'Pesquisar custos' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Typography variant="body2" color="text.secondary">
              {rows.length === 1 ? '1 custo' : `${rows.length} custos`} · Total:{' '}
              <Box component="b" className="tabular" sx={{ color: 'text.primary' }}>
                {formatCents(total)}
              </Box>
            </Typography>
          </Stack>
          <Divider />
          {rows.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              Nenhum custo corresponde à pesquisa.
            </Typography>
          ) : (
            <TableContainer>
              <Table aria-label="Custos" sx={{ minWidth: 980 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Nome</TableCell>
                    <TableCell>Onde foi comprado</TableCell>
                    <TableCell align="right">Quantidade</TableCell>
                    <TableCell align="right">Usado</TableCell>
                    <TableCell align="right">Restante</TableCell>
                    <TableCell align="right">Valor final</TableCell>
                    <TableCell>Pago por</TableCell>
                    <TableCell align="right">Preço por unidade</TableCell>
                    <TableCell>Estado</TableCell>
                    <TableCell sx={{ width: 140 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.id} hover sx={{ '&:last-child td': { border: 0 }, ...(c.status !== 'active' && { '& td': { color: 'text.secondary' } }) }}>
                      <TableCell sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</TableCell>
                      <TableCell sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>{c.store ?? '—'}</TableCell>
                      <TableCell align="right" className="tabular">
                        {formatNumber(c.quantity)}
                      </TableCell>
                      <TableCell align="right" className="tabular">
                        {formatNumber(c.usedQuantity)}
                      </TableCell>
                      <TableCell align="right" className="tabular" sx={{ fontWeight: 600 }}>
                        {formatNumber(c.remainingQuantity)}
                      </TableCell>
                      <TableCell align="right" className="tabular">
                        {formatCents(c.totalCents)}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 240 }}>
                        <PaidByCell paidBy={c.paidBy} totalCents={c.totalCents} label={c.name} save={(splits) => savePaidBy(c, splits)} />
                      </TableCell>
                      <TableCell align="right" className="tabular" sx={{ fontWeight: 600 }}>
                        {formatUnitCost(c.unitCostCents)}
                      </TableCell>
                      <TableCell>
                        <Pill {...STATUS[c.status]}>{STATUS[c.status].label}</Pill>
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Editar">
                          <IconButton size="small" aria-label={`Editar ${c.name}`} onClick={() => setEditing({ open: true, cost: c })}>
                            <EditOutlined fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        {c.status === 'liquidated' ? (
                          <Tooltip title="Reabrir (volta a contar só o que foi usado nas encomendas)">
                            <IconButton size="small" aria-label={`Reabrir ${c.name}`} disabled={liquidate.isPending} onClick={() => liquidate.mutate({ id: c.id, liquidated: false })}>
                              <ReplayRounded fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        ) : (
                          <Tooltip title="Marcar como liquidado (tudo usado)">
                            <IconButton size="small" aria-label={`Liquidar ${c.name}`} onClick={() => setLiquidating(c)}>
                              <TaskAltRounded fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        <Tooltip title="Eliminar">
                          <IconButton size="small" aria-label={`Eliminar ${c.name}`} onClick={() => setRemoving(c)}>
                            <DeleteOutlineRounded fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
      )}
      <CostDialog open={editing.open} cost={editing.cost} onClose={() => setEditing((e) => ({ ...e, open: false }))} />
      <ConfirmDialog
        open={!!liquidating}
        title="Marcar como liquidado?"
        confirmLabel="Sim, liquidar"
        busy={liquidate.isPending}
        onClose={() => setLiquidating(null)}
        onConfirm={() => liquidating && liquidate.mutate({ id: liquidating.id, liquidated: true })}
      >
        {liquidating && (
          <>
            <b>«{liquidating.name}»</b> passa a estar totalmente usado: {liquidating.remainingQuantity > 0 ? (
              <>
                {liquidating.remainingQuantity === 1 ? 'a unidade restante conta' : `as ${formatNumber(liquidating.remainingQuantity)} unidades restantes contam`} como usada{liquidating.remainingQuantity === 1 ? '' : 's'} ({formatCents(liquidating.totalCents - liquidating.usedCents)}) e{' '}
              </>
            ) : (
              ''
            )}
            deixa de aparecer nos extras ao criar produtos. Pode reabri-lo depois.
          </>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!removing}
        title="Eliminar custo?"
        confirmLabel="Eliminar"
        danger
        busy={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      >
        <b>«{removing?.name}»</b> é eliminado (por exemplo, se foi registado por engano): deixa de contar nos custos e de estar disponível como extra. Os produtos e as encomendas que já o usam mantêm o valor registado.
      </ConfirmDialog>
    </>
  );
}
